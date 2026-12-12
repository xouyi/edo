import type { Ref } from 'vue'

/**
 * Tracks the text the reader has selected inside `container`. Works with touch selection:
 * it listens to `selectionchange` (fired by mobile browsers) and never touches the selection itself, so the native
 * handles keep working. It keeps the last quote for a short grace period, because tapping an action button can
 * collapse the selection on some browsers.
 *
 * `placement` says where to show the action bar so it stays clear of the selection and of the system's own menu:
 * at the bottom, unless the selected text is in the lower part of the screen, then at the top.
 */
export function useSelectionQuote(container: Ref<HTMLElement | null | undefined>) {
  const quote = ref('')
  const visible = ref(false)
  const placement = ref<'top' | 'bottom'>('bottom')
  let hideTimer: ReturnType<typeof setTimeout> | undefined

  /** Bar height (two rows of buttons on a phone) and the space the top bar takes, in px. */
  const barHeight = () => (window.innerWidth < 640 ? 124 : 68)
  /**
   * Puts the bar where it hides the least of the selection: the side with room outside the visible part of the selection;
   * when the selection fills the screen, the side whose selection handle is off screen (so no handle is ever covered).
   */
  function place(range: Range) {
    const rect = range.getBoundingClientRect()
    const rects = range.getClientRects()
    const first = rects[0] ?? rect
    const last = rects[rects.length - 1] ?? rect
    const h = window.innerHeight
    const visTop = Math.max(rect.top, 0)
    const visBottom = Math.min(rect.bottom, h)
    if (h - visBottom >= barHeight() + 16) placement.value = 'bottom'
    else if (visTop >= 64 + barHeight()) placement.value = 'top'
    else if (last.bottom > h) placement.value = 'bottom'
    else if (first.top < 0) placement.value = 'top'
    else placement.value = visTop > h - visBottom ? 'top' : 'bottom'
  }
  let raf = 0
  function onScroll() {
    if (!visible.value) return
    cancelAnimationFrame(raf)
    raf = requestAnimationFrame(() => {
      const sel = document.getSelection()
      if (sel && !sel.isCollapsed && sel.rangeCount > 0) place(sel.getRangeAt(0))
    })
  }

  function update() {
    const sel = document.getSelection()
    const root = container.value
    if (sel && root && !sel.isCollapsed && sel.rangeCount > 0 && root.contains(sel.getRangeAt(0).commonAncestorContainer)) {
      const text = sel.toString().replace(/\s+/g, ' ').trim()
      if (text.length >= 3) {
        clearTimeout(hideTimer)
        quote.value = text.slice(0, 1000)
        place(sel.getRangeAt(0))
        visible.value = true
        return
      }
    }
    clearTimeout(hideTimer)
    hideTimer = setTimeout(() => (visible.value = false), 600)
  }

  function clear() {
    clearTimeout(hideTimer)
    visible.value = false
    quote.value = ''
    document.getSelection()?.removeAllRanges()
  }

  onMounted(() => {
    document.addEventListener('selectionchange', update)
    window.addEventListener('scroll', onScroll, { passive: true })
  })
  onBeforeUnmount(() => {
    document.removeEventListener('selectionchange', update)
    window.removeEventListener('scroll', onScroll)
    cancelAnimationFrame(raf)
    clearTimeout(hideTimer)
  })

  return { quote, visible, placement, clear }
}
