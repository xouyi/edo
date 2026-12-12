
/** Whether this server runs with `EDO_SIGNUP=open`. Set on the server (see plugins/signup-mode.ts), carried to the browser in the page payload. Never contains the allow-list. */
export function useSignupOpen() {
  return useState<boolean>('edo-signup-open', () => false)
}
