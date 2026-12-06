import { parseArgs } from 'node:util'
import { UsageError } from './errors.ts'

type OptionSpec = Record<string, { type: 'string' | 'boolean' }>
type Values<O extends OptionSpec> = {
  [K in keyof O]?: O[K]['type'] extends 'boolean' ? boolean : string
} & { json?: boolean }

/** Strict argument parsing; every command also accepts `--json`. */
export function parse<const O extends OptionSpec>(
  argv: string[],
  options: O,
  limits: { min?: number; max?: number } = {},
): { values: Values<O>; positionals: string[] } {
  try {
    const r = parseArgs({ args: argv, options: { ...options, json: { type: 'boolean' } }, allowPositionals: true })
    if (r.positionals.length < (limits.min ?? 0)) throw new UsageError('missing argument (see --help)')
    if (r.positionals.length > (limits.max ?? Infinity)) throw new UsageError(`unexpected argument "${r.positionals[limits.max ?? 0]}"`)
    return { values: r.values as unknown as Values<O>, positionals: r.positionals }
  } catch (e) {
    if (e instanceof UsageError) throw e
    throw new UsageError((e as Error).message)
  }
}
