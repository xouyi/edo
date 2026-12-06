import { youtubeId } from '@edo/format'

export type VideoResult =
  | { url: string; status: 'ok'; title: string; channel: string }
  | { url: string; status: 'missing'; reason: string }
  | { url: string; status: 'unknown'; reason: string }

const FAIL_CODES = new Set([400, 401, 403, 404])

/** 200 = exists, 400/401/403/404 = does not, anything else (or no answer) = could not tell. */
export async function checkVideo(url: string, timeoutMs = 8000): Promise<VideoResult> {
  if (!youtubeId(url)) return { url, status: 'missing', reason: 'not an https YouTube video URL' }
  // EDO_OEMBED_URL exists so end-to-end tests can avoid the real network.
  const endpoint = process.env.EDO_OEMBED_URL ?? 'https://www.youtube.com/oembed'
  try {
    const res = await fetch(`${endpoint}?url=${encodeURIComponent(url)}&format=json`, { signal: AbortSignal.timeout(timeoutMs) })
    if (res.status === 200) {
      const data = (await res.json().catch(() => ({}))) as { title?: string; author_name?: string }
      return { url, status: 'ok', title: data.title ?? '', channel: data.author_name ?? '' }
    }
    if (FAIL_CODES.has(res.status)) return { url, status: 'missing', reason: `YouTube answered ${res.status}: video not found or not public` }
    return { url, status: 'unknown', reason: `YouTube answered ${res.status}` }
  } catch (e) {
    return { url, status: 'unknown', reason: `could not reach YouTube (${(e as Error).message})` }
  }
}
