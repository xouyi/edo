import type { Ref } from 'vue'

/**
 * Marks horizontally scrollable tables (`.elf-md-table`, made by ElfMarkdown) inside `root` with `data-fade-start` / `data-fade-end`
 * while there is more to scroll to on that side; main.css turns the marks into an edge fade, so a wide table on a phone
 * does not look cut off. Tables appear late (the markdown renders on the client), hence the MutationObserver.
 */
export function useScrollFades(root: Ref<HTMLElement | null | undefined>) {
  const mark = (el: Element) => {
    const t = el as HTMLElement
    const max = t.scrollWidth - t.clientWidth
    t.toggleAttribute('data-fade-start', max > 2 && t.scrollLeft > 2)
    t.toggleAttribute('data-fade-end', max > 2 && t.scrollLeft < max - 2)
  }
  const all = () => root.value?.querySelectorAll('.elf-md-table').forEach(mark)
  let raf = 0
  const later = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(all) }
  const onScroll = (e: Event) => { if ((e.target as Element | null)?.classList?.contains('elf-md-table')) mark(e.target as Element) }
  let mo: MutationObserver | undefined
  onMounted(() => {
    const el = root.value
    if (!el) return
    el.addEventListener('scroll', onScroll, { capture: true, passive: true })
    mo = new MutationObserver(later)
    mo.observe(el, { childList: true, subtree: true })
    window.addEventListener('resize', later)
    later()
  })
  onBeforeUnmount(() => {
    root.value?.removeEventListener('scroll', onScroll, { capture: true })
    mo?.disconnect()
    window.removeEventListener('resize', later)
    cancelAnimationFrame(raf)
  })
}
