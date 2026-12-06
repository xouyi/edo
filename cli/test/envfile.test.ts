import { expect, test } from 'bun:test'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { loadEnv } from '../src/lib/siteenv.ts'
import { tmp } from './helpers.ts'

test('env files: quotes, comments, export prefix, equals signs; the environment wins', async () => {
  const f = join(await tmp(), '.env')
  await writeFile(f, `# a comment\nA=1\nexport B="two words" # trailing\nC='q#1'\nD=a=b\nEDO_TEST_ENVWIN=file\n`)
  process.env.EDO_TEST_ENVWIN = 'env'
  try {
    const e = await loadEnv(f)
    expect(e).toMatchObject({ A: '1', B: 'two words', C: 'q#1', D: 'a=b', EDO_TEST_ENVWIN: 'env' })
  } finally {
    delete process.env.EDO_TEST_ENVWIN
  }
  await expect(loadEnv(join(f, 'missing'))).rejects.toThrow('cannot read env file')
})
