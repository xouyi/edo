import { expect, test } from 'bun:test'
import { isPublicPath } from '../server/utils/publicpaths.ts'

test('only the listed pages and prefixes are reachable without a session', () => {
  for (const p of ['/welcome', '/login', '/login/', '/guide', '/terms', '/privacy', '/forgot', '/reset', '/auth/confirm', '/auth/error', '/_nuxt/x.js', '/icons/icon.svg', '/api/public/auth/recover', '/manifest.webmanifest']) {
    expect([p, isPublicPath(p, false)]).toEqual([p, true])
  }
  for (const p of ['/', '/projects', '/projects/a/b', '/settings', '/review', '/api/app/me', '/api/app/today', '/api/v1/me', '/api', '/api/publicx', '/api/public', '/auth', '/auth/other', '/login/x', '/welcomex', '/_nuxt', '/icons', '/__nuxt_error', '/@vite/client', '/node_modules/x']) {
    expect([p, isPublicPath(p, false)]).toEqual([p, false])
    expect([p, isPublicPath(p, true)]).toEqual([p, false])
  }
})

test('/signup follows the sign-up mode, and dev-server paths are public in a dev build only', () => {
  expect(isPublicPath('/signup', false)).toBe(false)
  expect(isPublicPath('/signup/', true)).toBe(true)
  expect(isPublicPath('/__nuxt_error', false, true)).toBe(true)
  expect(isPublicPath('/api/app/me', true, true)).toBe(false)
})
