<script lang="ts">
// Cloudflare Turnstile, explicit rendering. The script is loaded once per page load, shared by every widget.
type Api = {
  render(el: HTMLElement, o: Record<string, unknown>): string
  reset(id: string): void
  remove(id: string): void
}
let script: Promise<Api> | undefined
function loadTurnstile(): Promise<Api> {
  const w = window as unknown as { turnstile?: Api }
  return (script ??= new Promise<Api>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    s.async = true
    s.onload = () => (w.turnstile ? resolve(w.turnstile) : reject(new Error('no turnstile')))
    s.onerror = () => { script = undefined; s.remove(); reject(new Error('blocked')) }
    document.head.append(s)
  }))
}
</script>

<script setup lang="ts">
// The bot check for a form that ends in a Supabase Auth call. v-model is the token ('' until there is one). A token works once:
// after ANY submit attempt call reset() on this component (template ref) to get a fresh one. Renders nothing when no site key is set.
const token = defineModel<string>({ default: '' })
const siteKey = useTurnstileSiteKey()
const box = ref<HTMLElement>()
const state = ref<'loading' | 'waiting' | 'done' | 'error'>('loading')
let id: string | undefined
let gone = false
let observer: MutationObserver | undefined

const scheme = () => (getComputedStyle(document.documentElement).colorScheme.includes('dark') ? 'dark' : 'light')

async function draw() {
  token.value = ''
  state.value = 'loading'
  try {
    const api = await loadTurnstile()
    if (gone || !box.value) return
    if (id) api.remove(id)
    const again = () => { token.value = ''; state.value = 'waiting'; if (id) api.reset(id) }
    id = api.render(box.value, {
      sitekey: siteKey.value,
      theme: scheme(),
      size: 'flexible',
      callback: (t: string) => { token.value = t; state.value = 'done' },
      'expired-callback': again,
      'timeout-callback': again,
      'error-callback': () => { token.value = ''; state.value = 'error' },
    })
    state.value = 'waiting'
  } catch {
    state.value = 'error'
  }
}

function reset() {
  if (!id) return void draw()
  token.value = ''
  state.value = 'waiting'
  ;(window as unknown as { turnstile?: Api }).turnstile?.reset(id)
}
defineExpose({ reset })

async function retry() {
  const w = window as unknown as { turnstile?: Api }
  if (id) w.turnstile?.remove(id)
  id = undefined
  await draw()
}

onMounted(() => {
  if (!siteKey.value) return
  void draw()
  // The theme can change while the page is open: a rendered widget cannot be re-themed, so draw it again.
  let last = scheme()
  observer = new MutationObserver(() => { const now = scheme(); if (now !== last) { last = now; void retry() } })
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
})
onBeforeUnmount(() => {
  gone = true
  observer?.disconnect()
  if (id) (window as unknown as { turnstile?: Api }).turnstile?.remove(id)
})
</script>

<template>
  <div v-if="siteKey" class="flex flex-col gap-1">
    <!-- 65 px is the height of the widget: reserved so the form does not jump when it appears. -->
    <div class="min-h-[65px] w-full">
      <div v-show="state !== 'error'" ref="box" class="w-full" />
      <div v-if="state === 'error'" role="alert" class="flex flex-col items-start gap-1 text-sm text-destructive-text">
        <p>The check could not load. Check your connection, or switch off a content blocker for this site.</p>
        <ElfButton type="button" variant="outline" class="min-h-11" @click="retry">Try the check again</ElfButton>
      </div>
    </div>
    <p class="min-h-5 text-sm text-muted-foreground" role="status">
      {{ state === 'done' ? 'Check passed.' : state === 'error' ? '' : state === 'loading' ? 'Loading the check…' : 'Finish the check above to continue.' }}
    </p>
  </div>
</template>
