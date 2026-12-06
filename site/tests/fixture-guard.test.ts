import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

// Fixture mode must be impossible to enable in a production build. The real proof is `dev/verify-prod-build.sh`
// (builds a copy and greps the output); this test keeps the source structure that makes the proof hold:
// outside `dev/`, any reference to the fixture sits inside an `import.meta.dev` condition, which the bundler
// replaces with `false` and removes.
const root = join(import.meta.dir, '..')
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    if (f === 'node_modules' || f === '.nuxt' || f === '.output' || f === 'dev' || f === 'tests') return []
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|vue)$/.test(f) ? [p] : []
  })
}

describe('fixture guard', () => {
  const files = [...walk(join(root, 'app')), ...walk(join(root, 'server'))]
  test('every reference to the fixture is behind import.meta.dev', () => {
    const offenders: string[] = []
    for (const f of files) {
      const lines = readFileSync(f, 'utf8').split('\n')
      lines.forEach((line, i) => {
        if (!/EDO_FIXTURE|dev\/fixture|__edoFixture/.test(line) || /^\s*\/\//.test(line)) return
        // The guard must be on this line or one of the three before it.
        const near = lines.slice(Math.max(0, i - 3), i + 1).join('\n')
        if (!/import\.meta\.dev/.test(near)) offenders.push(`${relative(root, f)}:${i + 1}`)
      })
    }
    expect(offenders).toEqual([])
  })
  test('only dev-guarded files import from dev/', () => {
    for (const f of files) {
      const src = readFileSync(f, 'utf8')
      if (/from\s+['"][^'"]*\/dev\/fixture|import\(['"][^'"]*dev\/fixture/.test(src)) expect(src).toMatch(/import\.meta\.dev/)
    }
  })
  test('nothing outside dev/ imports the fixture statically', () => {
    for (const f of files) expect(readFileSync(f, 'utf8')).not.toMatch(/^import .* from ['"][^'"]*dev\/fixture/m)
  })
  test('the fixture files carry the marker the build check greps for', () => {
    expect(readFileSync(join(root, 'dev/fixture/index.ts'), 'utf8')).toContain('__EDO_FIXTURE_MARKER__')
  })
})
