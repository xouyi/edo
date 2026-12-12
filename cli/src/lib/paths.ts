import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const PACKAGE_NAME = '@xouyi/edo'

/** Folder of this module, both when run from source (cli/src/lib) and from the bundle (<pkg>/dist). */
const here = (): string => (typeof import.meta.dir === 'string' ? import.meta.dir : dirname(fileURLToPath(import.meta.url)))

/** The folder that holds the @xouyi/edo package.json: `cli/` in a checkout, `node_modules/@xouyi/edo` once installed. */
export function findPackageDir(start = here()): string {
  for (let dir = resolve(start); ; dir = dirname(dir)) {
    try {
      if (JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).name === PACKAGE_NAME) return dir
    } catch {}
    if (dirname(dir) === dir) throw new Error(`cannot locate the ${PACKAGE_NAME} package folder from ${start}`)
  }
}

export const packageDir = findPackageDir()

/**
 * Folders that may hold a data bundle (`skills` or `migrations`), best first.
 * In a repository checkout (cli/src exists) the repo's own folder wins, so a stale build copy in cli/ never shadows
 * the files being edited. An installed package has no src/ and uses the copies shipped inside it.
 */
export function bundleDirs(name: 'skills' | 'migrations', repoRelative: string): string[] {
  const shipped = join(packageDir, name)
  const repo = join(packageDir, '..', repoRelative)
  return existsSync(join(packageDir, 'src')) ? [repo, shipped] : [shipped]
}
