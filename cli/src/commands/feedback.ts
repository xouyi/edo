import { parse } from '../lib/args.ts'
import { Api } from '../lib/api.ts'
import { CliError } from '../lib/errors.ts'
import { requireCredentials } from '../lib/global.ts'
import { emit } from '../lib/io.ts'

export const usage = `edo feedback resolve <id>... [--json]

Marks feedback items as handled on the site. Run "edo pull" afterwards to refresh .edo/feedback/.`

export async function run(argv: string[]): Promise<number> {
  const [sub, ...rest] = argv
  if (sub !== 'resolve') throw new CliError('usage: edo feedback resolve <id>...', 2)
  const { values, positionals } = parse(rest, {}, { min: 1 })
  const api = new Api(await requireCredentials())
  const results: { id: string; ok: boolean; error?: string }[] = []
  for (const id of positionals) {
    try {
      await api.resolveFeedback(id)
      results.push({ id, ok: true })
    } catch (e) {
      results.push({ id, ok: false, error: (e as Error).message })
    }
  }
  const lines = results.map((r) => (r.ok ? `resolved ${r.id}` : `FAILED ${r.id}: ${r.error}`))
  emit(values.json, { ok: results.every((r) => r.ok), results }, lines.join('\n'))
  return results.every((r) => r.ok) ? 0 : 1
}
