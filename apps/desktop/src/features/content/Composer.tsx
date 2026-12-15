import { Publish } from './SocialConnections'
import { useState, useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Sparkles, Copy, ImagePlus, Check } from 'lucide-react'
import {
  postText,
  postLimits,
  type Platform,
  type PostCopy,
  type ContentPost,
  type Campaign,
  type PostInput,
  type Asset,
} from '@social-medea/shared-types'
import { Button } from '@/components/ui/button'
import { request } from '@/features/ai/request'
import { thumbnail } from '@/features/media/thumbnail'

type Connection = { id: string; name: string; active: boolean; model: string; provider: string }
type Brand = { id: string; clientId: string; label: string; updatedAt: string }
type Props = {
  campaign?: Campaign
  workspace: string
  admin: boolean
  write: boolean
  brands: Brand[]
  initial: ContentPost | null
  defaultBrand: string
  saved: (p: ContentPost) => void
  lock: (v: boolean) => void
}
const field = 'block w-full min-w-0 mt-1 rounded-md border bg-background px-2 py-1.5 text-xs'
function fields(p: PostInput): PostInput {
  const { brandId, platform, caption, brief, imagePrompt, hashtags, day, assetId } = p
  return { brandId, platform, caption, brief, imagePrompt, hashtags, day, assetId }
}
export function Composer({
  workspace,
  admin,
  write,
  brands,
  initial,
  defaultBrand,
  campaign,
  saved,
  lock,
}: Props) {
  const [p, set] = useState<PostInput>(() =>
    initial
      ? fields(initial)
      : {
          brandId: defaultBrand,
          platform: campaign?.platforms[0] ?? 'Instagram',
          brief: campaign
            ? [campaign.objective, campaign.audience, campaign.brief]
                .filter(Boolean)
                .join('\n')
                .slice(0, 1500)
            : '',
          caption: '',
          hashtags: '',
          imagePrompt: '',
          assetId: null,
          day: campaign?.start ?? null,
        },
  )
  const [dirty, mark] = useState(false),
    [busy, wait] = useState(''),
    [error, fail] = useState(''),
    [note, say] = useState('')
  const [feedback, comment] = useState(''),
    [choice, choose] = useState(''),
    [knowledge, include] = useState(false)
  const [options, vary] = useState<PostCopy[]>([]),
    [image, render] = useState('')
  const [asset, attach] = useState<ContentPost['asset']>(initial?.asset ?? null)
  const [page, turn] = useState(0),
    [search, find] = useState(''),
    [picker, pick] = useState(false)
  const [url, show] = useState('')
  const running = useRef(false)
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )
  const editable = write && (!initial || initial.status === 'draft')
  const brand = brands.find((b) => b.id === p.brandId)
  const connections = useQuery({
    queryKey: ['ai-connections', workspace],
    queryFn: () => request<Connection[]>(workspace, 'GET', '/ai-connections'),
    enabled: admin && editable,
    retry: false,
  })
  const active = (connections.data ?? []).filter((c) => c.active)
  const ai = active.find((c) => c.id === choice) ?? (!choice ? active[0] : undefined)
  const media = useQuery({
    queryKey: ['content-assets', workspace, p.brandId, search, page],
    queryFn: () =>
      request<{ items: Asset[]; total: number }>(workspace, 'POST', '/media/list', {
        brandId: p.brandId,
        folder: '',
        kind: '',
        favorite: false,
        archived: false,
        page,
        search,
      }),
    enabled: editable && picker && !!brand,
    retry: false,
  })
  function patch(data: Partial<PostInput>) {
    set((prev) => ({ ...prev, ...data }))
    mark(true)
    say('')
    fail('')
  }
  function selectAsset(a: ContentPost['asset']) {
    attach(a)
    patch({ assetId: a?.id ?? null })
    show('')
    pick(false)
  }
  const api = <T,>(op: string, body: unknown) => request<T>(workspace, 'POST', '/content/' + op, body)
  async function work(label: string, fn: () => Promise<void>) {
    if (running.current) return
    running.current = true
    lock(true)
    wait(label)
    fail('')
    say('')
    try {
      await fn()
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Operation failed.')
    } finally {
      running.current = false
      wait('')
      lock(false)
    }
  }
  function action(op: 'save' | 'submit' | 'review', approve = false) {
    void work('Saving…', async () => {
      const previous = initial ? { id: initial.id, revision: initial.revision } : undefined
      const result = await api<ContentPost>(
        op,
        op === 'save'
          ? {
              ...p,
              previous,
              ...(!previous && campaign
                ? { campaign: { id: campaign.id, revision: campaign.revision } }
                : {}),
            }
          : op === 'submit'
            ? previous
            : { ...previous, approve, feedback },
      )
      set(fields(result))
      attach(result.asset)
      saved(result)
      mark(false)
      comment('')
      vary([])
      pick(false)
      say(
        result.status === 'approved'
          ? 'Approved for ' + result.day + '. No post was published.'
          : result.status === 'review'
            ? 'Submitted for review.'
            : 'Draft saved.',
      )
    })
  }
  const text = postText(p),
    length = Array.from(text).length,
    limit = postLimits[p.platform]
  return (
    <section
      className="min-w-0 space-y-3 rounded-lg border p-4"
      data-unsaved-post={dirty || !!image || !!feedback || options.length > 0}
      data-post-busy={!!busy}
    >
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">{initial ? 'Post · ' + initial.status : 'New post'}</h2>
        <Button
          variant="ghost"
          size="xs"
          disabled={!text || !!busy}
          onClick={() =>
            void work('Copying…', async () => {
              await navigator.clipboard.writeText(text)
              say('Copied caption and hashtags.')
            })
          }
        >
          <Copy />
          Copy
        </Button>
      </div>
      {admin && initial?.status === 'approved' && <Publish workspace={workspace} post={initial} />}
      {initial?.feedback && (
        <p className="rounded bg-muted p-2 whitespace-pre-wrap">Reviewer · {initial.feedback}</p>
      )}
      <fieldset disabled={!!busy} className="min-w-0 space-y-3">
        <fieldset disabled={!editable} className="grid min-w-0 grid-cols-2 gap-3">
          <label className="col-span-2">
            Client and brand
            <select
              className={field}
              disabled={!!initial || !!campaign}
              value={p.brandId}
              onChange={(e) => {
                if (
                  p.brandId &&
                  (p.brief ||
                    p.caption ||
                    p.hashtags ||
                    p.imagePrompt ||
                    asset ||
                    image ||
                    options.length) &&
                  !window.confirm('Switch brands and clear the current post?')
                )
                  return
                patch({
                  brandId: e.target.value,
                  assetId: null,
                  ...(p.brandId ? { brief: '', caption: '', hashtags: '', imagePrompt: '' } : {}),
                })
                attach(null)
                show('')
                turn(0)
                find('')
                vary([])
                include(false)
                render('')
              }}
            >
              <option value="">Select a brand</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Platform
            <select
              className={field}
              value={p.platform}
              onChange={(e) => {
                patch({ platform: e.target.value as Platform })
                vary([])
              }}
            >
              {Object.keys(postLimits).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Planned date
            <input
              type="date"
              className={field}
              value={p.day ?? ''}
              onChange={(e) => patch({ day: e.target.value || null })}
            />
          </label>
          <label className="col-span-2">
            Creative brief
            <textarea
              className={field}
              maxLength={1500}
              rows={2}
              value={p.brief}
              placeholder="What should this post achieve? Include the offer, audience and call to action."
              onChange={(e) => patch({ brief: e.target.value })}
            />
          </label>
        </fieldset>
        {editable && admin && (
          <div className="space-y-2 rounded-md bg-muted/40 p-3">
            <label>
              AI connection
              <select className={field} value={ai?.id ?? ''} onChange={(e) => choose(e.target.value)}>
                {!ai && <option value="">Select an active connection in AI Agents</option>}
                {active.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.model}
                  </option>
                ))}
              </select>
            </label>
            {connections.error && <p>{connections.error.message}</p>}
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={knowledge} onChange={(e) => include(e.target.checked)} />
              Include Brand Knowledge and AI-approved documents
            </label>
            <p className="text-muted-foreground">
              Generation sends the brand profile and brief to {ai?.provider ?? 'your provider'}. Provider
              charges may apply.
            </p>
            <Button
              size="sm"
              disabled={!brand || !ai || !p.brief.trim() || !!busy}
              onClick={() =>
                void work('Writing variations…', async () => {
                  if (!brand || !ai) return
                  vary(
                    await api<PostCopy[]>('generate', {
                      clientId: brand.clientId,
                      brandId: brand.id,
                      updatedAt: brand.updatedAt,
                      connectionId: ai.id,
                      brief: p.brief,
                      platform: p.platform,
                      includeKnowledge: knowledge,
                    }),
                  )
                })
              }
            >
              <Sparkles />
              Generate variations
            </Button>
            {options.map((o, i) => (
              <button
                key={i}
                className="block w-full rounded-md border bg-background p-3 text-left hover:border-primary"
                onClick={() => patch(o)}
              >
                <strong>Use option {i + 1}</strong>
                <span className="mt-1 block whitespace-pre-wrap break-words">{postText(o)}</span>
              </button>
            ))}
          </div>
        )}
        <label className="block">
          Caption
          <textarea
            className={field}
            rows={6}
            readOnly={!editable}
            value={p.caption}
            maxLength={5000}
            placeholder="Write a caption or choose a variation"
            onChange={(e) => patch({ caption: e.target.value })}
          />
        </label>
        <label className="block">
          Hashtags
          <input
            className={field}
            readOnly={!editable}
            maxLength={700}
            value={p.hashtags}
            onChange={(e) => patch({ hashtags: e.target.value })}
          />
        </label>
        <p className={'text-right ' + (length > limit ? 'text-destructive' : 'text-muted-foreground')}>
          {length} / {limit} characters
        </p>
        {editable && admin && (
          <details className="rounded-md border p-3">
            <summary className="cursor-pointer font-medium">AI image · OpenAI</summary>
            <textarea
              aria-label="Image prompt"
              className={field}
              rows={3}
              maxLength={3000}
              value={p.imagePrompt}
              onChange={(e) => patch({ imagePrompt: e.target.value })}
            />
            <p className="my-2 text-muted-foreground">
              Select an OpenAI connection above. Only this prompt goes to gpt-image-1. One 1024 × 1024
              image per paid request.
            </p>
            <Button
              variant="outline"
              size="sm"
              disabled={
                !!busy || !brand || !p.imagePrompt.trim() || ai?.provider !== 'openai' || !!image
              }
              onClick={() =>
                void work('Generating image…', async () =>
                  render(
                    await api<string>('image', {
                      brandId: p.brandId,
                      connectionId: ai?.id,
                      prompt: p.imagePrompt,
                    }),
                  ),
                )
              }
            >
              <ImagePlus />
              Generate image
            </Button>
            {image && (
              <div className="space-y-2">
                <img
                  className="my-2 max-h-64 rounded"
                  alt="Generated preview"
                  src={'data:image/png;base64,' + image}
                />
                <Button
                  size="sm"
                  onClick={() =>
                    void work('Saving to Media Library…', async () => {
                      const file = new File(
                        [Uint8Array.from(atob(image), (c) => c.charCodeAt(0))],
                        'studio-' + Date.now() + '.png',
                        { type: 'image/png' },
                      )
                      const a = await request<Asset>(workspace, 'POST', '/media/upload', {
                        brandId: p.brandId,
                        name: file.name,
                        bytes: await file.arrayBuffer(),
                        thumbnail: await thumbnail(file),
                        folder: 'AI Studio',
                        tags: ['ai', p.platform.toLowerCase()],
                      })
                      selectAsset(a)
                      render('')
                      say('Image saved. Save the draft to keep the attachment.')
                    })
                  }
                >
                  Save to library and attach
                </Button>
                <Button variant="ghost" onClick={() => render('')}>
                  Discard
                </Button>
              </div>
            )}
          </details>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {asset && (
            <>
              {asset.thumbnail && (
                <img
                  alt=""
                  className="size-12 rounded"
                  src={'data:image/jpeg;base64,' + asset.thumbnail}
                />
              )}
              {asset.name}
              {asset.archived ? ' · archived' : ''}
              <Button
                size="xs"
                variant="outline"
                onClick={() =>
                  void work('Loading media…', async () => {
                    if (url) {
                      show('')
                      return
                    }
                    const bytes = await request<ArrayBuffer>(workspace, 'POST', '/media/download', {
                      id: asset.id,
                      action: 'Preview',
                    })
                    show(URL.createObjectURL(new Blob([bytes], { type: asset.mime })))
                  })
                }
              >
                {url ? 'Hide' : 'Preview'}
              </Button>
              {editable && (
                <Button size="xs" variant="ghost" onClick={() => selectAsset(null)}>
                  Detach
                </Button>
              )}
            </>
          )}
          {editable && (
            <Button variant="outline" size="sm" disabled={!brand} onClick={() => pick(!picker)}>
              {picker ? 'Close library' : 'Choose media'}
            </Button>
          )}
        </div>
        {url &&
          (asset?.mime.startsWith('image/') ? (
            <img className="max-h-80" src={url} alt="Post attachment" />
          ) : (
            <video controls className="max-h-80" src={url} />
          ))}
        {picker && (
          <div className="space-y-2 rounded border p-2">
            <input
              placeholder="Search images and videos"
              className={field}
              value={search}
              onChange={(e) => {
                find(e.target.value)
                turn(0)
              }}
            />
            {media.error?.message}
            <div className="grid max-h-52 grid-cols-3 gap-2 overflow-auto">
              {media.data?.items
                .filter((a) => /^(image|video)\//.test(a.mime))
                .map((a) => (
                  <button
                    className="truncate rounded border p-1 hover:border-primary"
                    key={a.id}
                    onClick={() => selectAsset(a)}
                  >
                    {a.thumbnail && (
                      <img
                        className="h-16 w-full object-contain"
                        src={'data:image/jpeg;base64,' + a.thumbnail}
                        alt=""
                      />
                    )}
                    {a.name}
                  </button>
                ))}
            </div>
            {!media.data?.total && (
              <p>{media.isFetching ? 'Loading…' : 'Add assets in Media Library.'}</p>
            )}
            <Button variant="ghost" size="xs" disabled={!page} onClick={() => turn(page - 1)}>
              Previous
            </Button>{' '}
            {page + 1}{' '}
            <Button
              variant="ghost"
              size="xs"
              disabled={(page + 1) * 36 >= (media.data?.total ?? 0)}
              onClick={() => turn(page + 1)}
            >
              Next
            </Button>
          </div>
        )}
        {editable && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              disabled={!!busy || !brand || !p.caption.trim() || !dirty}
              onClick={() => action('save')}
            >
              Save draft
            </Button>
            <Button
              variant="outline"
              disabled={!!busy || !initial || dirty || !p.day || length > limit || !!image}
              onClick={() => action('submit')}
            >
              Submit for review
            </Button>
            <span className="text-muted-foreground">
              {dirty ? 'Unsaved changes' : !p.day ? 'Set a date to submit.' : ''}
            </span>
          </div>
        )}
        {admin && initial?.status === 'review' && (
          <div className="space-y-2">
            <textarea
              className={field}
              value={feedback}
              maxLength={1000}
              placeholder="Review feedback"
              onChange={(e) => comment(e.target.value)}
            />
            <Button disabled={!!busy} onClick={() => action('review', true)}>
              <Check />
              Approve
            </Button>{' '}
            <Button
              variant="outline"
              disabled={!!busy || !feedback.trim()}
              onClick={() => action('review')}
            >
              Request changes
            </Button>
          </div>
        )}
      </fieldset>
      {busy && <p role="status">{busy}</p>}
      {note && (
        <p role="status" className="text-emerald-600">
          {note}
        </p>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </section>
  )
}
