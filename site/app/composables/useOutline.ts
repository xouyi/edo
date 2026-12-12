import type { Ref } from 'vue'

export interface OutlineItem { id: string; text: string; level: 2 | 3 }

/**
 * "On this page": the headings of the rendered lesson plus scroll-spy. The markdown renders lazily on the client, so the
 * list is rebuilt whenever the article's DOM changes. Headings without an id get one (stable, from their text).
 */
export function useOutline(container: Ref<HTMLElement | null | undefined>) {
  const items = ref<OutlineItem[]>([])
  const active = ref('')
  let heads: HTMLElement[] = []
  let observer: MutationObserver | undefined
  let frame = 0

  function collect() {
    const root = container.value
    if (!root) return
    const found = [...root.querySelectorAll<HTMLElement>('h2, h3')].filter((h) => h.textContent?.trim())
    const used = new Set<string>()
    heads = found
    items.value = found.map((h, i) => {
      let id = h.id
      if (!id) {
        const base = (h.textContent ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || `section-${i + 1}`
        id = base
        for (let n = 2; used.has(id) || document.getElementById(id); n++) id = `${base}-${n}`
        h.id = id
      }
      used.add(id)
      return { id, text: (h.textContent ?? '').trim(), level: h.tagName === 'H3' ? 3 : 2 }
    })
    spy()
  }

  /** The current section is the last heading that has reached the reading line near the top of the screen. */
  function spy() {
    frame = 0
    let cur = ''
    for (const h of heads) {
      if (h.getBoundingClientRect().top <= 140) cur = h.id
      else break
    }
    active.value = cur
  }
  const onScroll = () => { if (!frame) frame = requestAnimationFrame(spy) }

  function go(id: string) {
    const el = document.getElementById(id)
    if (!el) return
    el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
    active.value = id
  }

  onMounted(() => {
    watch(container, (el) => {
      observer?.disconnect()
      if (!el) return
      observer = new MutationObserver(() => collect())
      observer.observe(el, { childList: true, subtree: true })
      collect()
    }, { immediate: true })
    window.addEventListener('scroll', onScroll, { passive: true })
  })
  onBeforeUnmount(() => {
    observer?.disconnect()
    window.removeEventListener('scroll', onScroll)
    if (frame) cancelAnimationFrame(frame)
  })
  return { items, active, go, refresh: collect }
}
