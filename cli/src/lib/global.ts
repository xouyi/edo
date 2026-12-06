import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { CliError } from './errors.ts'

export const configPath = () => join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'edo', 'config.json')

export interface Credentials {
  site: string
  key: string
}

/** Site and key from the config file; EDO_SITE / EDO_API_KEY override it. Null when incomplete. */
export async function loadCredentials(): Promise<Credentials | null> {
  let file: Partial<Credentials> = {}
  try {
    file = JSON.parse(await readFile(configPath(), 'utf8'))
  } catch {}
  const site = process.env.EDO_SITE || file.site
  const key = process.env.EDO_API_KEY || file.key
  return site && key ? { site, key } : null
}

export async function requireCredentials(): Promise<Credentials> {
  const c = await loadCredentials()
  if (!c) throw new CliError('not logged in: run "edo login" (or set EDO_SITE and EDO_API_KEY)')
  return c
}

export async function saveCredentials(c: Credentials): Promise<string> {
  const path = configPath()
  await mkdir(dirname(path), { recursive: true, mode: 0o700 })
  await writeFile(path, JSON.stringify(c, null, 2) + '\n', { mode: 0o600 })
  await chmod(path, 0o600) // writeFile's mode is ignored when the file already exists
  return path
}
