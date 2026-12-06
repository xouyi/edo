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

  function update() {
    const sel = document.getSelection()
    const root = container.value
    if (sel && root && !sel.isCollapsed && sel.rangeCount > 0 && root.contains(sel.getRangeAt(0).commonAncestorContainer)) {
      const text = sel.toString().replace(/\s+/g, ' ').trim()
      if (text.length >= 3) {
        clearTimeout(hideTimer)
        quote.value = text.slice(0, 1000)
        const rect = sel.getRangeAt(0).getBoundingClientRect()
        placement.value = rect.bottom > window.innerHeight * 0.62 ? 'top' : 'bottom'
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

  onMounted(() => document.addEventListener('selectionchange', update))
  onBeforeUnmount(() => {
    document.removeEventListener('selectionchange', update)
    clearTimeout(hideTimer)
  })

  return { quote, visible, placement, clear }
}
