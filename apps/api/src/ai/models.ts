import { BadRequestException, ServiceUnavailableException } from '@nestjs/common'
import { z } from 'zod'

const roots = {
  openai: 'https://api.openai.com/v1',
  anthropic: 'https://api.anthropic.com/v1',
  google: 'https://generativelanguage.googleapis.com/v1beta',
  openrouter: 'https://openrouter.ai/api/v1',
}
type Provider = keyof typeof roots

function headers(provider: Provider, key: string): Record<string, string> {
  if (provider === 'google') return { 'x-goog-api-key': key }
  if (provider === 'anthropic') return { 'x-api-key': key, 'anthropic-version': '2023-06-01' }
  return { Authorization: 'Bearer ' + key }
}

function rejection(status: number) {
  if (status === 401 || status === 403) return 'Check the API key and project permissions.'
  if (status === 429 || status === 402) return 'Check billing, quota and rate limits.'
  if (status === 404) return 'Model unavailable. Refresh the list and check model permissions.'
  if (status === 400 || status === 422)
    return 'Check the key, model ID and support for image input and text output.'
  return 'Check provider availability and try again.'
}

async function fetchData(url: string, options: RequestInit) {
  try {
    const res = await fetch(url, { ...options, redirect: 'error' })
    if (!res.ok) {
      await res.body?.cancel()
      throw new BadRequestException(
        `Provider rejected request (${res.status}). ${rejection(res.status)}`,
      )
    }
    const result = await res.json()
    if (result?.error)
      throw new BadRequestException('Provider returned an error. Check model access and quota.')
    return result
  } catch (e) {
    if (e instanceof BadRequestException) throw e
    throw new ServiceUnavailableException(
      'Provider timed out or returned an invalid response. Try again.',
    )
  }
}

export async function listModels(provider: Provider, key: string) {
  const ids = new Set<string>()
  const signal = AbortSignal.timeout(25000)
  const url = new URL(roots[provider] + '/models')
  if (provider === 'anthropic') url.searchParams.set('limit', '1000')
  if (provider === 'google') url.searchParams.set('pageSize', '1000')
  for (let page = 0; page < 30; page++) {
    const result = await fetchData(url.href, { headers: headers(provider, key), signal })
    const rows = provider === 'google' ? result?.models : result?.data
    if (!Array.isArray(rows)) throw new ServiceUnavailableException('Invalid provider model list.')
    for (const row of rows) {
      const id = provider === 'google' ? row?.name : row?.id
      if (typeof id === 'string') {
        const value = provider === 'google' ? id.replace(/^models\//, '') : id
        if (value && value.length <= 200 && !/\s/.test(value)) ids.add(value)
      }
    }
    const cursor = provider === 'google' ? result.nextPageToken : result.has_more ? result.last_id : null
    if (!cursor && !result.has_more) return [...ids].sort()
    if (typeof cursor !== 'string' || !cursor) break
    url.searchParams.set(provider === 'google' ? 'pageToken' : 'after_id', cursor)
  }
  throw new ServiceUnavailableException('Incomplete model list. Try refreshing.')
}

// A synthetic red square. No user documents or workflow data leave the server.
const sample =
  'iVBORw0KGgoAAAANSUhEUgAAAIAAAACACAIAAABMXPacAAABWklEQVR4nO3OQQ0AMBAEofVv+iqDxzRBALvtg/wgzg/i/CDOD+L8IM4P4vwgzg/i/CDOD+L8IM4P4vwgzg/i/CDOD+L8IM4P4vwgzg/i/CDOD+L8IM4P4vwgzg/i/CDOD+L8IM4P4vwgzg/i/CDOD+L8IM4P4vwgzg/i/CDOD+L8IM4P4vwgzg/i/CDOD+L8IM4P4vwgzg/i/CDOD+L8IM4P4vwgzg/i/CDOD+L8IM4P4vwgzg/i/CDOD+L8IM4P4vwgzg/i/CDOD+L8IM4P4vwgzg/i/CDOD+L8IM4P4vwgzg/i/CDOD+L8IM4P4vwgzg/i/CDOD+L8IM4P4vwgzg/i/CDOD+L8IM4P4vwgzg/i/CDOD+L8IM4P4vwgzg/i/CDOD+L8IM4P4vwgzg/i/CDOD+L8IM4P4vwgzg/i/CDOD+L8IM4P4vwgzg/i/CDOD+L8IM4P4vwg7gEgaMOyrMtNTwAAAABJRU5ErkJggg=='
export async function testModel(provider: Provider, key: string, selected: string) {
  const model = provider === 'openai' && /^gpt-/i.test(selected) ? selected.toLowerCase() : selected
  const prompt = 'What color is this square? Reply with one English color word only.'
  let path: string, body: unknown
  if (provider === 'google') {
    if (!/^[a-zA-Z0-9._-]+$/.test(model)) throw new BadRequestException('Choose a Gemini model ID.')
    path = '/models/' + model + ':generateContent'
    body = {
      contents: [{ parts: [{ text: prompt }, { inlineData: { mimeType: 'image/png', data: sample } }] }],
      generationConfig: { maxOutputTokens: 256 },
    }
  } else {
    const anthropic = provider === 'anthropic'
    path = anthropic ? '/messages' : '/chat/completions'
    const image = anthropic
      ? { type: 'image', source: { type: 'base64', media_type: 'image/png', data: sample } }
      : { type: 'image_url', image_url: { url: 'data:image/png;base64,' + sample } }
    body = {
      model,
      ...(provider === 'openai' ? { max_completion_tokens: 256 } : { max_tokens: 256 }),
      messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, image] }],
    }
  }
  const result = await fetchData(roots[provider] + path, {
    method: 'POST',
    headers: { ...headers(provider, key), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(40000),
  })
  const text =
    provider === 'anthropic'
      ? result?.content?.find?.((part: { type: string }) => part.type === 'text')?.text
      : provider === 'google'
        ? result?.candidates?.[0]?.content?.parts?.[0]?.text
        : result?.choices?.[0]?.message?.content
  const verified = z
    .string()
    .regex(/^red[.!]?$/i)
    .safeParse(typeof text === 'string' ? text.trim() : text).success
  if (!verified)
    throw new BadRequestException(
      'Model accepted the request but did not identify the test image. Try another vision model.',
    )
  return { connected: true, status: 200, verified: true, model }
}

export async function generateText(provider: Provider, key: string, selected: string, prompt: string) {
  const model = provider === 'openai' && /^gpt-/i.test(selected) ? selected.toLowerCase() : selected
  const google = provider === 'google',
    anthropic = provider === 'anthropic'
  if (google && !/^[a-zA-Z0-9._-]+$/.test(model))
    throw new BadRequestException('Choose a Gemini model ID.')
  const path = google
    ? '/models/' + model + ':generateContent'
    : anthropic
      ? '/messages'
      : '/chat/completions'
  const body = google
    ? {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 5000 },
      }
    : {
        model,
        messages: [{ role: 'user', content: prompt }],
        ...(provider === 'openai' ? { max_completion_tokens: 5000 } : { max_tokens: 5000 }),
      }
  const data = await fetchData(roots[provider] + path, {
    method: 'POST',
    headers: { ...headers(provider, key), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(85000),
  })
  const text = google
    ? data?.candidates?.[0]?.content?.parts?.find?.((p: { thought?: boolean }) => !p.thought)?.text
    : anthropic
      ? data?.content?.find?.((p: { type: string }) => p.type === 'text')?.text
      : data?.choices?.[0]?.message?.content
  if (typeof text !== 'string' || text.length > 40000)
    throw new BadRequestException('No usable text returned. Check model support or try another model.')
  return text
}

export async function generateArtwork(key:string,prompt:string) {
 const data=await fetchData(roots.openai+'/images/generations',{
 method:'POST',headers:{...headers('openai',key),'Content-Type':'application/json'},
 body:JSON.stringify({model:'gpt-image-1',prompt,size:'1024x1024',quality:'medium',output_format:'png',n:1}),
 signal:AbortSignal.timeout(150000)})
 const image=z.string().max(16000000).startsWith('iVBORw0KGgo').base64().safeParse(data?.data?.[0]?.b64_json)
 if(!image.success)throw new BadRequestException('The provider did not return a usable PNG.')
 return image.data
}
