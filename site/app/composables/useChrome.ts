export interface ChromeState {
  /** Hide the top bar and the bottom bars (set while the reader scrolls down). */
  hidden: boolean
  /** The reader owns the bottom of the screen: the shell's bottom navigation steps aside on phones. */
  immersive: boolean
  /** Replaces the page name in the top bar. */
  title: string
  sub: string
  /** Where the back arrow in the top bar goes. */
  back: string
  /** Show the reading-settings button in the top bar. */
  reader: boolean
  settingsOpen: boolean
  /** Let the page use more of the width (reader with a side panel). */
  wide: boolean
}

const EMPTY: ChromeState = { hidden: false, immersive: false, title: '', sub: '', back: '', reader: false, settingsOpen: false, wide: false }

/** State shared between the shell (top bar, bottom navigation) and pages that take over parts of it. */
export function useChrome() {
  const chrome = useState<ChromeState>('edo-chrome', () => ({ ...EMPTY }))
  const reset = () => { chrome.value = { ...EMPTY } }
  return { chrome, reset }
}
