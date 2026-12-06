/** Text size and line width of the reader, remembered on this device (localStorage, never required). */
export function useReaderPrefs() {
  const prefs = useState<ReaderPrefs>('edo-reader-prefs', () => ({ ...DEFAULT_READER_PREFS }))
  const loaded = useState('edo-reader-prefs-loaded', () => false)
  onMounted(() => {
    if (loaded.value) return
    loaded.value = true
    try {
      prefs.value = parseReaderPrefs(localStorage.getItem(READER_PREFS_KEY))
    } catch { /* storage blocked: defaults */ }
  })
  function set(next: Partial<ReaderPrefs>) {
    prefs.value = { ...prefs.value, ...next }
    try {
      localStorage.setItem(READER_PREFS_KEY, JSON.stringify(prefs.value))
    } catch { /* not remembered, still applied */ }
  }
  const style = computed(() => readerStyle(prefs.value))
  return { prefs, set, style }
}
