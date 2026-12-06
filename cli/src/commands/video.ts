import { parse } from '../lib/args.ts'
import { emit } from '../lib/io.ts'
import { pmap } from '../lib/io.ts'
import { checkVideo } from '../lib/youtube.ts'

export const usage = `edo video check <url>... [--json]

Prints the title and channel of each YouTube video. Exit 1 if any URL does not resolve
(including when YouTube cannot be reached: an unverified link should not go into a lesson).`

export async function run(argv: string[]): Promise<number> {
  const { values, positionals } = parse(argv, {}, { min: 1 })
  const results = await pmap(positionals, 4, (u) => checkVideo(u))
  const lines = results.map((r) =>
    r.status === 'ok' ? `ok       ${r.url}  "${r.title}" by ${r.channel}` : `${r.status === 'missing' ? 'MISSING ' : 'UNKNOWN '} ${r.url}  ${r.reason}`,
  )
  emit(values.json, { ok: results.every((r) => r.status === 'ok'), videos: results }, lines.join('\n'))
  return results.every((r) => r.status === 'ok') ? 0 : 1
}
