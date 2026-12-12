// Password and e-mail rules shared by the sign-up form (browser) and the sign-up route (server).
export const PASSWORD_MIN = 12
// bcrypt (what Supabase Auth uses) ignores everything after 72 bytes: refuse instead of silently truncating.
export const PASSWORD_MAX_BYTES = 72

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]+$/

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const e = raw.trim().toLowerCase()
  return e.length <= 254 && EMAIL_RE.test(e) ? e : null
}

/** The first problem with a new password, as a sentence for the user, or null. */
export function passwordProblem(pw: unknown): string | null {
  if (typeof pw !== 'string' || !pw) return 'Enter a password.'
  if (pw.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`
  if (new TextEncoder().encode(pw).length > PASSWORD_MAX_BYTES) return `Use at most ${PASSWORD_MAX_BYTES} bytes (about ${PASSWORD_MAX_BYTES} plain characters).`
  return null
}

export interface PasswordStrength {
  /** 0 = empty, 1 = too short, 2 = acceptable, 3 = good, 4 = strong */
  level: 0 | 1 | 2 | 3 | 4
  label: string
}

/** A rough hint, not a guarantee: length counts most, a repeated character or a single character class counts against. */
export function passwordStrength(pw: string): PasswordStrength {
  if (!pw) return { level: 0, label: '' }
  if (pw.length < PASSWORD_MIN) return { level: 1, label: `${PASSWORD_MIN - pw.length} more character${PASSWORD_MIN - pw.length === 1 ? '' : 's'} needed` }
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length
  const distinct = new Set(pw).size
  let score = pw.length >= 20 ? 3 : pw.length >= 16 ? 2 : 1
  if (classes >= 3 || /\s/.test(pw)) score += 1
  if (distinct < Math.ceil(pw.length / 3)) score -= 1
  const level = Math.max(2, Math.min(4, score + 1)) as 2 | 3 | 4
  return { level, label: level === 2 ? 'Acceptable' : level === 3 ? 'Good' : 'Strong' }
}
