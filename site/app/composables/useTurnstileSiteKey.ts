/** The PUBLIC Turnstile site key, or '' when the bot check is off. Set on the server per request (see plugins/turnstile.ts). */
export function useTurnstileSiteKey() {
  return useState<string>('edo-turnstile-site-key', () => '')
}
