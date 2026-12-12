<script setup lang="ts">
import { youtubeId } from '@edo/format'
import { ExternalLink, Play, TriangleAlert } from '@lucide/vue'

// A video card. Nothing is requested from YouTube until the learner taps play: the placeholder is drawn locally (no thumbnail,
// because a thumbnail comes from YouTube's image host). The tap swaps in a youtube-nocookie.com iframe that starts playing by itself
// (`autoplay=1`, `allow="autoplay"`, the tap is the user gesture), keeps playing inline on iPhones (`playsinline=1`) and is sent a
// Referer (`referrerpolicy`; YouTube refuses embeds without one with "Error 153"). The player reports its errors through the
// IFrame API (postMessage); when the owner of the video disallows embedding, or the video is gone, the card says so and offers
// "Watch on YouTube" instead of a broken player.
const props = defineProps<{ url: string; title: string; channel?: string; why?: string }>()

const ORIGIN = 'https://www.youtube-nocookie.com'
const id = computed(() => youtubeId(props.url))
const watchUrl = computed(() => `https://www.youtube.com/watch?v=${id.value}`)

const active = ref(false)
const failure = ref<'' | 'embed' | 'missing' | 'other'>('')
const stalled = ref(false)
const frame = ref<HTMLIFrameElement | null>(null)
const playBtn = ref<HTMLButtonElement | null>(null)
const origin = ref('')

const src = computed(() => {
  const q = new URLSearchParams({ autoplay: '1', playsinline: '1', rel: '0', modestbranding: '1', enablejsapi: '1' })
  if (origin.value) q.set('origin', origin.value)
  return `${ORIGIN}/embed/${id.value}?${q}`
})

function start() {
  origin.value = location.origin
  failure.value = ''
  stalled.value = false
  active.value = true
}

let timer: ReturnType<typeof setInterval> | undefined
let stallTimer: ReturnType<typeof setTimeout> | undefined
let playing = false

function post(msg: object) {
  frame.value?.contentWindow?.postMessage(JSON.stringify(msg), ORIGIN)
}
/** Tells the player we want its events (it ignores messages sent before it is ready, so ask a few times). */
function listen() {
  let n = 0
  clearInterval(timer)
  timer = setInterval(() => {
    post({ event: 'listening', id: 1, channel: 'widget' })
    if (++n > 12) clearInterval(timer)
  }, 400)
}

function onMessage(e: MessageEvent) {
  if (e.origin !== ORIGIN || e.source !== frame.value?.contentWindow || typeof e.data !== 'string') return
  let d: { event?: string; info?: unknown }
  try { d = JSON.parse(e.data) } catch { return }
  clearInterval(timer)
  if (d.event === 'onError') {
    const code = Number(d.info)
    failure.value = code === 101 || code === 150 || code === 153 ? 'embed' : code === 100 ? 'missing' : 'other'
    return
  }
  const info = (d.info ?? {}) as { playerState?: number }
  if (d.event === 'onReady' || d.event === 'initialDelivery') {
    // Some browsers (iPhone) do not carry the tap into the frame; ask once more, and if it still does not start, say what to do.
    post({ event: 'command', func: 'playVideo', args: '' })
    clearTimeout(stallTimer)
    stallTimer = setTimeout(() => { if (!playing) stalled.value = true }, 3500)
  }
  if (typeof info.playerState === 'number') {
    playing = info.playerState === 1 || info.playerState === 3
    if (playing) stalled.value = false
  }
}

onMounted(() => window.addEventListener('message', onMessage))
onBeforeUnmount(() => { window.removeEventListener('message', onMessage); clearInterval(timer); clearTimeout(stallTimer) })
watch(active, async (a) => { if (a) { playing = false; await nextTick(); frame.value?.focus() } })
</script>

<template>
  <ElfCard v-if="id" as="figure" class="video-card gap-0 overflow-hidden py-0">
    <div class="relative aspect-video w-full overflow-hidden bg-black">
      <!-- The iframe: only after the tap. -->
      <iframe
        v-if="active && !failure"
        ref="frame"
        :src="src"
        :title="`${title} (YouTube video)`"
        class="absolute inset-0 size-full border-0"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowfullscreen
        referrerpolicy="strict-origin-when-cross-origin"
        @load="listen"
      />
      <div v-else-if="failure" class="absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-y-auto bg-muted p-4 text-center" role="alert">
        <TriangleAlert class="size-7 shrink-0 text-muted-foreground" aria-hidden="true" />
        <p class="max-w-sm text-sm leading-snug">
          {{ failure === 'missing' ? 'This video is no longer available on YouTube.' : failure === 'embed' ? 'The owner of this video does not allow it to play on other sites.' : 'YouTube could not play this video here.' }}
        </p>
        <a :href="watchUrl" target="_blank" rel="noopener noreferrer" class="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <ExternalLink class="size-4" aria-hidden="true" />Watch on YouTube
        </a>
      </div>
      <!-- The placeholder: drawn locally, so YouTube sees nothing until play is pressed. -->
      <button
        v-else
        ref="playBtn"
        type="button"
        class="video-play group absolute inset-0 flex size-full flex-col items-center justify-center gap-3 px-4 text-center focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ring"
        :aria-label="`Play video: ${title}`"
        @click="start"
      >
        <span class="flex size-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform motion-safe:group-hover:scale-105 motion-safe:group-active:scale-95"><Play class="size-7 translate-x-0.5 fill-current" aria-hidden="true" /></span>
        <span class="text-sm font-medium text-foreground">Play video</span>
        <span class="max-w-xs text-xs leading-snug text-muted-foreground">Nothing is loaded from YouTube until you press play.</span>
      </button>
    </div>
    <p v-if="stalled && active && !failure" class="border-t px-4 py-2 text-xs text-muted-foreground" role="status">Did not start? Press the play button in the player.</p>
    <figcaption class="flex flex-col gap-1 p-4">
      <span class="break-words font-medium leading-snug">{{ title }}</span>
      <span v-if="channel" class="break-words text-sm text-muted-foreground">{{ channel }}</span>
      <span v-if="why" class="break-words text-sm">{{ why }}</span>
      <div class="-mx-2 -mb-2 mt-1 flex flex-wrap items-center gap-x-1">
        <a v-if="!failure" :href="watchUrl" target="_blank" rel="noopener noreferrer" class="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
          <ExternalLink class="size-4" aria-hidden="true" />Watch on YouTube<span class="sr-only"> (opens in a new tab)</span>
        </a>
        <slot name="actions" />
      </div>
    </figcaption>
  </ElfCard>
</template>

<style scoped>
.video-play {
  background:
    radial-gradient(circle at 50% 45%, color-mix(in oklab, var(--color-primary) 16%, transparent), transparent 65%),
    var(--color-muted);
}
</style>
