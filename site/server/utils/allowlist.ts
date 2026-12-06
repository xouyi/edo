/** Parses `EDO_ALLOWED_EMAILS` (comma-separated). Empty or unset means nobody is allowed. */
export function parseAllowList(raw: string | undefined | null): string[] {
  return (raw ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
}

export function isAllowedEmail(email: string | null | undefined, allowList: string[]): boolean {
  if (!email) return false
  return allowList.includes(email.trim().toLowerCase())
}
