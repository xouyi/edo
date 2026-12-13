// Bot check (Cloudflare Turnstile). The site only carries the token; Supabase Auth verifies it (secret key lives in its dashboard).

/** Turnstile tokens are at most 2048 characters. Anything else is treated as "no token" and Supabase answers for it. */
export const captchaTokenOf = (v: unknown): string | undefined => (typeof v === 'string' && v.length > 0 && v.length <= 2048 ? v : undefined)

/** Supabase's answer to a missing or rejected token (auth-js ErrorCode `captcha_failed`). */
export const isCaptchaError = (e: { code?: string } | null | undefined): boolean => e?.code === 'captcha_failed'

export const CAPTCHA_FAILED_MESSAGE = 'The check did not pass. Try again.'
