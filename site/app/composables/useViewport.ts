export type ViewportMode = 'phone' | 'tablet' | 'desktop'

/** Current layout class: phone below 768px, tablet 768-1023px, desktop from 1024px. The server renders 'phone'. */
export function useViewport() {
  return useState<ViewportMode>('edo-viewport', () => 'phone')
}

/** Mounted once, in the shell: keeps the shared viewport state current. */
export function useViewportWatcher() {
  const mode = useViewport()
  onMounted(() => {
    const desktop = window.matchMedia('(min-width: 1024px)')
    const tablet = window.matchMedia('(min-width: 768px)')
    const update = () => { mode.value = desktop.matches ? 'desktop' : tablet.matches ? 'tablet' : 'phone' }
    update()
    desktop.addEventListener('change', update)
    tablet.addEventListener('change', update)
    onBeforeUnmount(() => {
      desktop.removeEventListener('change', update)
      tablet.removeEventListener('change', update)
    })
  })
  return mode
}
