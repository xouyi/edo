import { describe, expect, test } from 'bun:test'
import { captchaTokenOf, isCaptchaError } from '../shared/utils/captcha'

describe('captcha helpers', () => {
  test('captchaTokenOf keeps a sane string only', () => {
    expect(captchaTokenOf('abc')).toBe('abc')
    expect(captchaTokenOf('')).toBeUndefined()
    expect(captchaTokenOf('x'.repeat(2049))).toBeUndefined()
    expect(captchaTokenOf(42)).toBeUndefined()
    expect(captchaTokenOf(undefined)).toBeUndefined()
  })
  test('isCaptchaError matches the auth-js code', () => {
    expect(isCaptchaError({ code: 'captcha_failed' })).toBe(true)
    expect(isCaptchaError({ code: 'weak_password' })).toBe(false)
    expect(isCaptchaError(null)).toBe(false)
  })
})
