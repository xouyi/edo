import { describe, expect, test } from 'bun:test'
import { openToken, sealToken } from '../server/utils/sealed'

const SECRET = 'x'.repeat(40)
const Q = { id: 'p1', type: 'single', prompt: 'p', options: ['a', 'b'], answer: 1 }

describe('sealed tokens', () => {
  test('round trip', () => {
    const t = sealToken(SECRET, 'practice', 'u1', Q, 60_000)
    expect(openToken(SECRET, 'practice', 'u1', t)).toEqual(Q)
  })

  test('the answer is not readable in the token', () => {
    const t = sealToken(SECRET, 'practice', 'u1', { ...Q, answer: 'SECRET-ANSWER-XYZ' }, 60_000)
    expect(Buffer.from(t, 'base64url').toString('latin1')).not.toContain('SECRET-ANSWER-XYZ')
    expect(t).not.toContain('SECRET-ANSWER-XYZ')
  })

  test('tokens are randomised', () => {
    expect(sealToken(SECRET, 'practice', 'u1', Q, 1000)).not.toBe(sealToken(SECRET, 'practice', 'u1', Q, 1000))
  })

  test('tampering is rejected in every region', () => {
    const t = sealToken(SECRET, 'practice', 'u1', Q, 60_000)
    const raw = Buffer.from(t, 'base64url')
    for (const i of [0, 13, 30, raw.length - 1]) {
      const bad = Buffer.from(raw)
      bad[i] = bad[i]! ^ 1
      expect(openToken(SECRET, 'practice', 'u1', bad.toString('base64url'))).toBeNull()
    }
    expect(openToken(SECRET, 'practice', 'u1', t.slice(0, -4))).toBeNull()
    expect(openToken(SECRET, 'practice', 'u1', '')).toBeNull()
    expect(openToken(SECRET, 'practice', 'u1', 'not a token!')).toBeNull()
  })

  test('expired', () => {
    const t = sealToken(SECRET, 'practice', 'u1', Q, 1000, 10_000)
    expect(openToken(SECRET, 'practice', 'u1', t, 10_999)).toEqual(Q)
    expect(openToken(SECRET, 'practice', 'u1', t, 11_000)).toBeNull()
  })

  test('wrong user, wrong secret, wrong purpose', () => {
    const t = sealToken(SECRET, 'practice', 'u1', Q, 60_000)
    expect(openToken(SECRET, 'practice', 'u2', t)).toBeNull()
    expect(openToken('y'.repeat(40), 'practice', 'u1', t)).toBeNull()
    expect(openToken(SECRET, 'other', 'u1', t)).toBeNull()
  })
})
