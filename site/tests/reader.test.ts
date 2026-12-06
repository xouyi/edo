import { describe, expect, test } from 'bun:test'
import { DEFAULT_READER_PREFS, minutesLeft, parseReaderPrefs, readerStyle, timeLeftLabel } from '../app/utils/reader'

describe('reader preferences', () => {
  test('defaults when nothing is stored', () => {
    expect(parseReaderPrefs(null)).toEqual(DEFAULT_READER_PREFS)
    expect(parseReaderPrefs('')).toEqual(DEFAULT_READER_PREFS)
  })
  test('accepts a valid value', () => {
    expect(parseReaderPrefs('{"size":3,"width":"wide"}')).toEqual({ size: 3, width: 'wide' })
  })
  test('ignores broken or out-of-range values field by field', () => {
    expect(parseReaderPrefs('{"size":9,"width":"wide"}')).toEqual({ size: 1, width: 'wide' })
    expect(parseReaderPrefs('{"size":2,"width":"huge"}')).toEqual({ size: 2, width: 'normal' })
    expect(parseReaderPrefs('not json')).toEqual(DEFAULT_READER_PREFS)
  })
  test('style variables', () => {
    expect(readerStyle({ size: 1, width: 'narrow' })).toEqual({ '--reader-size': '1.0625rem', '--reader-measure': '54ch' })
  })
})

describe('time left', () => {
  test('counts down with the scroll position and never shows 0 before the end', () => {
    expect(minutesLeft(9, 0)).toBe(9)
    expect(minutesLeft(9, 0.5)).toBe(5)
    expect(minutesLeft(9, 0.95)).toBe(1)
    expect(minutesLeft(9, 1)).toBe(0)
  })
  test('clamps nonsense', () => {
    expect(minutesLeft(5, -3)).toBe(5)
    expect(minutesLeft(5, 7)).toBe(0)
  })
  test('label', () => {
    expect(timeLeftLabel(6, 0.5)).toBe('About 3 min left')
    expect(timeLeftLabel(6, 1)).toBe('End of lesson')
  })
})
