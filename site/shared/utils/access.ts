// The one access rule for the whole site. Pure: no environment, no I/O, so it can be tested as a truth table.
// Used by the server middleware, `resolveSession`, the API-key path and anything else that decides "may this account use edo".
// Nuxt auto-imports this file in app and server code (shared/utils).

export type SignupMode = 'open' | 'closed'

/** `EDO_SIGNUP`: only the exact word `closed` (any case, surrounding spaces ignored) closes the site. Unset or anything else is `open`. */
export function parseSignupMode(raw: string | null | undefined): SignupMode {
  return typeof raw === 'string' && raw.trim().toLowerCase() === 'closed' ? 'closed' : 'open'
}

export type AccessDenial =
  /** closed mode and the e-mail is not on the allow-list (or the list is empty) */
  | 'invitation-only'
  /** the e-mail address of the account is not confirmed (both modes) */
  | 'unconfirmed'
  /** the account has no e-mail address */
  | 'no-email'

export type AccessDecision = { allowed: true; owner: boolean } | { allowed: false; reason: AccessDenial }

export interface AccessInput {
  /** `EDO_SIGNUP`, raw or already parsed. Unset or unknown values mean `open`. */
  mode: string | null | undefined
  /** Parsed `EDO_ALLOWED_EMAILS`. In `closed` mode it gates access, in `open` mode it only designates owners. */
  allowList: readonly string[]
  email: string | null | undefined
  /** Must be exactly `true`; anything else (false, undefined, null) counts as unconfirmed. */
  confirmed: boolean | null | undefined
}

export function decideAccess(i: AccessInput): AccessDecision {
  const email = typeof i.email === 'string' ? i.email.trim().toLowerCase() : ''
  if (!email) return { allowed: false, reason: 'no-email' }
  const listed = i.allowList.some((e) => e.trim().toLowerCase() === email)
  const mode = parseSignupMode(i.mode)
  if (mode === 'closed' && !listed) return { allowed: false, reason: 'invitation-only' }
  if (i.confirmed !== true) return { allowed: false, reason: 'unconfirmed' }
  return { allowed: true, owner: listed }
}
