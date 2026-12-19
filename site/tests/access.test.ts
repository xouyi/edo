import { describe, expect, test } from 'bun:test'
import { decideAccess, parseSignupMode } from '../shared/utils/access'

const LIST = ['owner@example.com']

describe('parseSignupMode', () => {
  test('only the word closed closes; unset and everything else is open', () => {
    expect(parseSignupMode('closed')).toBe('closed')
    expect(parseSignupMode(' CLOSED ')).toBe('closed')
    for (const v of [undefined, null, '', 'open', 'false', '0', 'no', 'close', 'closed!', 'off', 'private']) expect(parseSignupMode(v)).toBe('open')
  })
})

describe('decideAccess: truth table', () => {
  type Row = { mode: string | undefined; list: string[]; email: string | null | undefined; confirmed: boolean | null | undefined; expect: string }
  const rows: Row[] = [
    // closed (explicit only): only listed AND confirmed
    { mode: 'closed', list: LIST, email: 'owner@example.com', confirmed: true, expect: 'allowed:owner' },
    { mode: ' CLOSED ', list: LIST, email: 'stranger@example.com', confirmed: true, expect: 'denied:invitation-only' },
    { mode: 'closed', list: LIST, email: ' Owner@Example.COM ', confirmed: true, expect: 'allowed:owner' },
    { mode: 'closed', list: LIST, email: 'owner@example.com', confirmed: false, expect: 'denied:unconfirmed' },
    { mode: 'closed', list: LIST, email: 'owner@example.com', confirmed: undefined, expect: 'denied:unconfirmed' },
    { mode: 'closed', list: LIST, email: 'owner@example.com', confirmed: null, expect: 'denied:unconfirmed' },
    { mode: 'closed', list: LIST, email: 'stranger@example.com', confirmed: true, expect: 'denied:invitation-only' },
    { mode: 'closed', list: LIST, email: 'stranger@example.com', confirmed: false, expect: 'denied:invitation-only' },
    { mode: 'closed', list: [], email: 'owner@example.com', confirmed: true, expect: 'denied:invitation-only' },
    { mode: undefined, list: [], email: 'anyone@example.com', confirmed: true, expect: 'allowed:user' },
    { mode: 'garbage', list: LIST, email: 'stranger@example.com', confirmed: true, expect: 'allowed:user' },
    { mode: 'closed', list: LIST, email: 'owner@example.com.evil.io', confirmed: true, expect: 'denied:invitation-only' },
    { mode: 'closed', list: LIST, email: 'xowner@example.com', confirmed: true, expect: 'denied:invitation-only' },
    { mode: 'closed', list: LIST, email: '', confirmed: true, expect: 'denied:no-email' },
    { mode: 'closed', list: LIST, email: undefined, confirmed: true, expect: 'denied:no-email' },
    { mode: 'closed', list: LIST, email: null, confirmed: true, expect: 'denied:no-email' },
    // open: any confirmed account; the list only marks owners
    { mode: 'open', list: LIST, email: 'owner@example.com', confirmed: true, expect: 'allowed:owner' },
    { mode: 'open', list: LIST, email: 'stranger@example.com', confirmed: true, expect: 'allowed:user' },
    { mode: 'open', list: [], email: 'stranger@example.com', confirmed: true, expect: 'allowed:user' },
    { mode: 'OPEN', list: [], email: 'stranger@example.com', confirmed: true, expect: 'allowed:user' },
    { mode: 'open', list: LIST, email: 'owner@example.com', confirmed: false, expect: 'denied:unconfirmed' },
    { mode: 'open', list: LIST, email: 'stranger@example.com', confirmed: false, expect: 'denied:unconfirmed' },
    { mode: 'open', list: [], email: 'stranger@example.com', confirmed: undefined, expect: 'denied:unconfirmed' },
    { mode: 'open', list: LIST, email: '', confirmed: true, expect: 'denied:no-email' },
    { mode: 'open', list: LIST, email: undefined, confirmed: true, expect: 'denied:no-email' },
  ]
  for (const r of rows) {
    test(`${r.mode ?? 'unset'} | list ${r.list.length} | ${JSON.stringify(r.email)} | confirmed ${String(r.confirmed)} -> ${r.expect}`, () => {
      const d = decideAccess({ mode: r.mode, allowList: r.list, email: r.email, confirmed: r.confirmed })
      const got = d.allowed ? `allowed:${d.owner ? 'owner' : 'user'}` : `denied:${d.reason}`
      expect(got).toBe(r.expect)
    })
  }
  test('a truthy but non-true confirmed value is not enough', () => {
    expect(decideAccess({ mode: 'open', allowList: [], email: 'a@b.c', confirmed: 'yes' as never }).allowed).toBe(false)
    expect(decideAccess({ mode: 'open', allowList: [], email: 'a@b.c', confirmed: 1 as never }).allowed).toBe(false)
  })
})

import { normalizeEmail, passwordProblem, passwordStrength } from '../shared/utils/password'

describe('password and e-mail rules', () => {
  test('minimum 12 characters, at most 72 bytes', () => {
    expect(passwordProblem('')).toBeTruthy()
    expect(passwordProblem(undefined)).toBeTruthy()
    expect(passwordProblem('a'.repeat(11))).toMatch(/12/)
    expect(passwordProblem('a'.repeat(12))).toBeNull()
    expect(passwordProblem('a'.repeat(72))).toBeNull()
    expect(passwordProblem('a'.repeat(73))).toMatch(/72/)
    expect(passwordProblem('é'.repeat(37))).toMatch(/72/) // 74 bytes
  })
  test('strength hint grows with length and variety', () => {
    expect(passwordStrength('').level).toBe(0)
    expect(passwordStrength('short').level).toBe(1)
    expect(passwordStrength('aaaaaaaaaaaa').level).toBe(2)
    expect(passwordStrength('correct horse battery staple').level).toBe(4)
    expect(passwordStrength('Tr0ub4dor&3xyz').level).toBeGreaterThanOrEqual(3)
  })
  test('normalizeEmail', () => {
    expect(normalizeEmail('  A@B.co ')).toBe('a@b.co')
    for (const bad of ['', 'a', 'a@b', '@b.co', 'a b@c.de', 'a@b.c<d', null, 5, 'a@b.co,c@d.ef']) expect(normalizeEmail(bad)).toBeNull()
    expect(normalizeEmail('a'.repeat(250) + '@b.co')).toBeNull()
  })
})
