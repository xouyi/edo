import { expect, test } from 'bun:test'
import { scanText } from '../src/lib/secrets.ts'
import { LESSON } from './helpers.ts'

const hits = (s: string) => scanText('lesson.md', s).length

test('flags common credential shapes', () => {
  expect(hits('-----BEGIN RSA PRIVATE KEY-----')).toBe(1)
  expect(hits('key: sk-ant-abcdefghijklmnopqrstuvwxyz0123')).toBe(1)
  expect(hits('token ghp_abcdefghijklmnopqrstuvwxyz0123456789')).toBe(1)
  expect(hits('aws AKIAABCDEFGHIJKLMNOP')).toBe(1)
  expect(hits('xoxb-1234567890-abcdefghij')).toBe(1)
  expect(hits('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTYifQ.abcdefghijk')).toBe(1)
  expect(hits('DB_PASSWORD=hunter2hunter2')).toBe(1)
  expect(hits('secret = "s3cr3tvalue"')).toBe(1)
})

test('reports the line and never echoes the secret', () => {
  const [issue] = scanText('lesson.md', 'ok\nsk-abcdefghijklmnopqrstuvwxyz')
  expect(issue?.path).toBe('L2')
  expect(issue?.message).not.toContain('abcdefghijkl')
})

test('edo:allow-secret on the same line silences it', () => {
  expect(hits('password=hunter2hunter2 # edo:allow-secret')).toBe(0)
  expect(hits('<!-- sk-abcdefghijklmnopqrstuvwxyz edo:allow-secret -->')).toBe(0)
  expect(hits('edo:allow-secret\npassword=hunter2hunter2')).toBe(1)
})

test('no false positive on an ordinary lesson', () => {
  const text = LESSON('', `Hashing a password is done with bcrypt. The \`password\` field is a string.

\`\`\`ts
const password = process.env.PASSWORD
const secret = getSecret()
const task = "ask-me-anything"
fetch(url, { headers: { Authorization: \`Bearer \${token}\` } })
\`\`\`

| key | meaning |
| --- | --- |
| sk | short key |
Set \`password=<your-password>\` in .env.
`)
  expect(scanText('lesson.md', text)).toEqual([])
})

test('the key formats this project itself uses are caught, look-alikes are not', () => {
  expect(hits('SUPABASE_SERVICE_KEY=sb_secret_AbCdEf0123456789_xyz')).toBe(1)
  expect(hits('EDO_API_KEY=edo_0123456789abcdefghijABCDEFGHIJ0123456789')).toBe(1)
  expect(hits('RESEND_API_KEY=re_AbCd1234_0123456789abcdefghij')).toBe(1)
  expect(hits('SUPABASE_KEY=sb_publishable_AbCdEf0123456789')).toBe(0)
  expect(hits('run edo_push_version, see re_export_all_the_things_from_here and sb_secret_...')).toBe(0)
})
