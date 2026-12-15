import { BadRequestException } from '@nestjs/common'
import { createHmac } from 'node:crypto'
import { z } from 'zod'

const config = z.object({
  META_APP_ID: z.string().regex(/^\d{5,30}$/),
  META_APP_SECRET: z.string().regex(/^[a-zA-Z0-9]{20,128}$/),
  META_REDIRECT_URI: z.string().regex(/^https:\/\/[a-z0-9.-]+\/api\/v1\/meta\/callback$/),
  META_GRAPH_VERSION: z
    .string()
    .regex(/^v\d{2}\.0$/)
    .default('v24.0'),
})
export function settings() {
  const c = config.safeParse(process.env)
  if (!c.success)
    throw new BadRequestException('Configure Meta app credentials and the HTTPS callback on the API.')
  return c.data
}
export function ready() {
  return config.safeParse(process.env).success
}
export const enabled = () => ready() && process.env.META_PUBLISHING === 'true'
export function loginURL(state: string) {
  const c = settings()
  return (
    'https://www.facebook.com/' +
    c.META_GRAPH_VERSION +
    '/dialog/oauth?' +
    new URLSearchParams({
      client_id: c.META_APP_ID,
      redirect_uri: c.META_REDIRECT_URI,
      state,
      response_type: 'code',
      scope:
        'pages_show_list,pages_read_engagement,pages_manage_posts,instagram_basic,instagram_content_publish',
    })
  )
}
export class DeliveryError extends Error {
  constructor(
    message: string,
    readonly uncertain = false,
  ) {
    super(message)
  }
}
async function graph(
  path: string,
  params: Record<string, string>,
  token?: string,
  write = false,
  publicPost = false,
) {
  const c = settings()
  const query = new URLSearchParams(params)
  if (token)
    query.set('appsecret_proof', createHmac('sha256', c.META_APP_SECRET).update(token).digest('hex'))
  const url = 'https://graph.facebook.com/' + c.META_GRAPH_VERSION + '/' + path
  try {
    const r = await fetch(write ? url : url + '?' + query, {
      method: write ? 'POST' : 'GET',
      body: write ? query : undefined,
      headers: token ? { Authorization: 'Bearer ' + token } : {},
      redirect: 'error',
      signal: AbortSignal.timeout(18000),
    })
    const data = await r.json()
    if (!r.ok || data?.error) {
      const code = Number(data?.error?.code) || r.status
      if (publicPost && (r.status >= 500 || !data?.error || data.error.is_transient))
        throw new DeliveryError('Delivery uncertain. Check Meta before taking further action.', true)
      throw new DeliveryError(
        code === 190
          ? 'Authorization expired. Reconnect Meta.'
          : 'Meta rejected the request (' + code + '). Check permissions, quota and media format.',
      )
    }
    return data
  } catch (e) {
    if (e instanceof DeliveryError) throw e
    throw new DeliveryError(
      publicPost ? 'No confirmation. Check the account directly.' : 'Meta unavailable. Try again.',
      publicPost,
    )
  }
}
const tokenSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().positive().optional(),
})
const id = z.string().regex(/^\d{1,40}$/)
const page = z.object({
  id,
  name: z.string(),
  access_token: z.string().min(1),
  instagram_business_account: z.object({ id, username: z.string().optional() }).nullish(),
})
export type Destination = {
  platform: 'Facebook' | 'Instagram'
  target: string
  name: string
  token: string
  expiresAt: number
}
export async function discover(code: string) {
  const c = settings()
  const client = { client_id: c.META_APP_ID, client_secret: c.META_APP_SECRET }
  const short = tokenSchema.parse(
    await graph('oauth/access_token', { ...client, code, redirect_uri: c.META_REDIRECT_URI }),
  )
  const long = tokenSchema.parse(
    await graph('oauth/access_token', {
      ...client,
      grant_type: 'fb_exchange_token',
      fb_exchange_token: short.access_token,
    }),
  )
  const expiresAt = Date.now() + 1000 * (long.expires_in ?? short.expires_in ?? 3600)
  const items: Destination[] = []
  let after = ''
  for (let i = 0; i < 10; i++) {
    const data = await graph(
      'me/accounts',
      {
        fields: 'id,name,access_token,instagram_business_account{id,username}',
        limit: '100',
        ...(after ? { after } : {}),
      },
      long.access_token,
    )
    for (const p of z.array(page).parse(data.data)) {
      const common = { token: p.access_token, expiresAt }
      items.push({ ...common, platform: 'Facebook', target: p.id, name: p.name })
      const ig = p.instagram_business_account
      if (ig)
        items.push({
          ...common,
          platform: 'Instagram',
          target: ig.id,
          name: ig.username ? '@' + ig.username : p.name + ' Instagram',
        })
    }
    after = data.paging?.next && data.paging?.cursors?.after
    if (!after) break
  }
  return items
}
export async function publish(
  platform: string,
  target: string,
  token: string,
  text: string,
  image?: string,
) {
  id.parse(target)
  let response
  if (platform === 'Facebook') {
    response = await graph(
      target + (image ? '/photos' : '/feed'),
      image ? { url: image, caption: text } : { message: text },
      token,
      true,
      true,
    )
  } else {
    if (platform !== 'Instagram' || !image) throw new DeliveryError('Instagram requires a JPEG photo.')
    const container = id.parse(
      (await graph(target + '/media', { image_url: image, caption: text }, token, true)).id,
    )
    for (let i = 0; i < 10; i++) {
      const status = (await graph(container, { fields: 'status_code' }, token)).status_code
      if (status === 'FINISHED') break
      if (status !== 'IN_PROGRESS' || i === 9)
        throw new DeliveryError('Instagram could not prepare the image. Check size and format.')
      await new Promise((resolve) => setTimeout(resolve, 3000))
    }
    response = await graph(target + '/media_publish', { creation_id: container }, token, true, true)
  }
  const remote = response?.post_id ?? response?.id
  if (typeof remote !== 'string' || !/^\d+(?:_\d+)?$/.test(remote))
    throw new DeliveryError('No post ID returned. Check Meta directly.', true)
  return remote
}
