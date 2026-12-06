import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { parseEnv } from 'node:util'
import { CliError } from './errors.ts'

export type Env = Record<string, string | undefined>

/** process.env, plus the variables of a dotenv file; variables already set in the environment win. */
export async function loadEnv(envFile?: string): Promise<Env> {
  if (!envFile) return { ...process.env }
  const text = await readFile(resolve(envFile), 'utf8').catch(() => {
    throw new CliError(`cannot read env file ${envFile}`, 2)
  })
  return { ...parseEnv(text), ...process.env }
}

const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]'])

/** Base URL of a Supabase project: https, or http only for this machine. Never includes a path. */
export function projectUrl(raw: string | undefined): string {
  if (!raw) throw new CliError('SUPABASE_URL is not set (environment or --env-file)', 2)
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    throw new CliError('SUPABASE_URL is not a valid URL', 2)
  }
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && LOCAL.has(u.hostname))) {
    throw new CliError('SUPABASE_URL must be https (http is only allowed for localhost)', 2)
  }
  return u.origin
}

/** Headers for a Supabase key. New sb_* keys are not JWTs and go only in `apikey`; legacy JWT keys also go in Authorization. */
export function keyHeaders(key: string): Record<string, string> {
  return key.startsWith('sb_') ? { apikey: key } : { apikey: key, authorization: `Bearer ${key}` }
}

/** Removes every given secret from a message. */
export function scrub(text: string, secrets: (string | undefined)[]): string {
  let out = text
  for (const s of secrets) if (s && s.length >= 4) out = out.split(s).join('***')
  return out
}
