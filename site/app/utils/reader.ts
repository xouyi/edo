/** Reading settings: four text sizes and three line widths, remembered per device. */
export const TEXT_SIZES = [
  { id: 0, label: 'Small', rem: 0.98 },
  { id: 1, label: 'Medium', rem: 1.0625 },
  { id: 2, label: 'Large', rem: 1.1875 },
  { id: 3, label: 'Extra large', rem: 1.3125 },
] as const
export const LINE_WIDTHS = [
  { id: 'narrow', label: 'Narrow', ch: 54 },
  { id: 'normal', label: 'Normal', ch: 65 },
  { id: 'wide', label: 'Wide', ch: 78 },
] as const
export type LineWidth = (typeof LINE_WIDTHS)[number]['id']
export interface ReaderPrefs { size: number; width: LineWidth }
export const DEFAULT_READER_PREFS: ReaderPrefs = { size: 1, width: 'normal' }
export const READER_PREFS_KEY = 'edo:reader'

/** Reads whatever is stored and returns a valid value; anything unexpected falls back to the defaults. */
export function parseReaderPrefs(raw: string | null | undefined): ReaderPrefs {
  try {
    const v = JSON.parse(raw ?? '') as Partial<ReaderPrefs>
    const size = Number.isInteger(v.size) && v.size! >= 0 && v.size! < TEXT_SIZES.length ? v.size! : DEFAULT_READER_PREFS.size
    const width = LINE_WIDTHS.some((w) => w.id === v.width) ? (v.width as LineWidth) : DEFAULT_READER_PREFS.width
    return { size, width }
  } catch {
    return { ...DEFAULT_READER_PREFS }
  }
}

export function readerStyle(p: ReaderPrefs): Record<string, string> {
  return {
    '--reader-size': `${TEXT_SIZES[p.size]?.rem ?? 1.0625}rem`,
    '--reader-measure': `${LINE_WIDTHS.find((w) => w.id === p.width)?.ch ?? 65}ch`,
  }
}

/** "About N min left", from the estimated lesson length and how far down the page the reader is (0..1). Never below 1 until done. */
export function minutesLeft(totalMinutes: number, ratio: number): number {
  const r = Math.min(1, Math.max(0, ratio))
  return r >= 0.985 ? 0 : Math.max(1, Math.ceil(totalMinutes * (1 - r)))
}

export function timeLeftLabel(totalMinutes: number, ratio: number): string {
  const m = minutesLeft(totalMinutes, ratio)
  return m === 0 ? 'End of lesson' : `About ${m} min left`
}
