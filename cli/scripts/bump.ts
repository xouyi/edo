#!/usr/bin/env bun
// Writes one version into the two files that must always agree. Usage: bun run bump 0.2.0
import { resolve } from 'node:path'

const version = process.argv[2] ?? ''
if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) {
  console.error('usage: bun run bump <version>   (for example 0.2.0)')
  process.exit(2)
}
const root = resolve(import.meta.dir, '../..')
for (const file of ['cli/package.json', 'skills/manifest.json']) {
  const path = resolve(root, file)
  const text = await Bun.file(path).text()
  // Replace only the first "version" line, so the file keeps its formatting.
  const next = text.replace(/"version":\s*"[^"]*"/, `"version": "${version}"`)
  if (next === text && !text.includes(`"version": "${version}"`)) throw new Error(`no version field in ${file}`)
  await Bun.write(path, next)
  console.log(`${file} -> ${version}`)
}
console.log(`next: update CHANGELOG.md, then  git commit -am "Release ${version}" && git tag v${version} && git push && git push --tags`)
