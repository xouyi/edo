import { createInterface } from 'node:readline/promises'
import type { Issue } from '@edo/format'

/** Prints `data` as JSON in --json mode (the only thing on stdout), otherwise the human text. */
export function emit(json: boolean | undefined, data: object, human: string): void {
  if (json) console.log(JSON.stringify(data, null, 2))
  else if (human) console.log(human)
}

export const isTTY = () => Boolean(process.stdin.isTTY)

export const formatIssue = (slug: string, i: Issue): string =>
  `${slug}/${i.file}${i.path ? ':' + i.path : ''} ${i.message}`

/** Prompts go to stderr so stdout stays clean. */
export async function ask(question: string, fallback = ''): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stderr })
  try {
    const answer = (await rl.question(fallback ? `${question} [${fallback}] ` : `${question} `)).trim()
    return answer || fallback
  } finally {
    rl.close()
  }
}

/** Hidden input. Trims by default (API keys); pass `trim: false` for passwords. */
export function askSecret(question: string, trim = true): Promise<string> {
  return new Promise((resolve) => {
    const stdin = process.stdin
    // Echo goes off before the prompt appears, so input that arrives right after it (a paste, a script) is never shown.
    stdin.setRawMode(true)
    process.stderr.write(question)
    stdin.resume()
    stdin.setEncoding('utf8')
    let buf = ''
    const finish = () => {
      stdin.setRawMode(false)
      stdin.pause()
      stdin.off('data', onData)
      process.stderr.write('\n')
    }
    const onData = (chunk: string) => {
      for (const c of chunk) {
        if (c === '\r' || c === '\n' || c === '\u0004') {
          finish()
          return resolve(trim ? buf.trim() : buf)
        }
        if (c === '\u0003') {
          finish()
          process.exit(130)
        }
        buf = c === '\u007f' || c === '\b' ? buf.slice(0, -1) : buf + c
      }
    }
    stdin.on('data', onData)
  })
}

/** Runs `fn` over `items` with at most `limit` in flight, keeping order. */
export async function pmap<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      out[i] = await fn(items[i] as T)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return out
}
