// Fixture mode: a stand-in for YouTube's oEmbed check (no network). Known sample videos verify; everything else does not,
// like a deleted or non-embeddable video.
import { youtubeId } from '@edo/format'

const KNOWN: Record<string, { title: string; channel: string }> = {
  jNQXAC9IVRw: { title: 'Me at the zoo', channel: 'jawed' },
  dQw4w9WgXcQ: { title: 'Rick Astley - Never Gonna Give You Up (Official Video)', channel: 'Rick Astley' },
  'aqz-KE-bpKQ': { title: 'Big Buck Bunny 60fps 4K - Official Blender Foundation Short Film', channel: 'Blender' },
}

export async function fixtureVerify(url: string) {
  const id = youtubeId(url)
  const hit = id ? KNOWN[id] : undefined
  return hit && id ? { url: `https://www.youtube.com/watch?v=${id}`, ...hit } : null
}
