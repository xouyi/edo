/**
 * Points relative `assets/...` references at the authenticated asset route for one lesson version.
 * Fenced code is left alone. Anything that is not an `assets/` path is untouched.
 */
export function rewriteAssetLinks(body: string, base: string): string {
  const re = /(\]\(\s*<?)(?:\.\/)?(assets\/[^)\s>]+)/g
  let fenced = false
  return body
    .split('\n')
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) fenced = !fenced
      return fenced ? line : line.replace(re, (_m, open: string, path: string) => `${open}${base}/${path}`)
    })
    .join('\n')
}
