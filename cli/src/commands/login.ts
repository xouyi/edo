import { parse } from '../lib/args.ts'
import { Api, normalizeSite } from '../lib/api.ts'
import { UsageError } from '../lib/errors.ts'
import { saveCredentials } from '../lib/global.ts'
import { ask, askSecret, emit, isTTY } from '../lib/io.ts'

export const usage = `edo login [--site <url>] [--key <key>] [--json]

Checks the site and API key with GET /me, then stores them in ~/.config/edo/config.json (mode 0600).
Without --key the key is prompted for and not echoed.`

export async function run(argv: string[]): Promise<number> {
  const { values } = parse(argv, { site: { type: 'string' }, key: { type: 'string' } }, { max: 0 })
  let { site, key } = values
  if (!site || !key) {
    if (!isTTY()) throw new UsageError('pass --site and --key (stdin is not a terminal, so edo cannot ask)')
    site ??= await ask('Site URL?')
    key ??= await askSecret('API key (hidden): ')
  }
  if (!key.startsWith('edo_')) throw new UsageError('API keys start with "edo_"')
  site = normalizeSite(site)
  const me = await new Api({ site, key }).me()
  const path = await saveCredentials({ site, key })
  emit(values.json, { ok: true, site, user: me.user.email, key: me.key.name, saved: path }, `logged in to ${site} as ${me.user.email} (key "${me.key.name}")\nsaved to ${path}`)
  return 0
}
