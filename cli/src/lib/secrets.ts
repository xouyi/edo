import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Issue } from '@edo/format'

const RULES: [name: string, re: RegExp][] = [
  ['a private key block', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['an API key (sk-...)', /\bsk-[A-Za-z0-9_-]{20,}/],
  ['a GitHub token (gh*_...)', /\bgh[pousr]_[A-Za-z0-9]{30,}/],
  ['an AWS access key (AKIA...)', /\bAKIA[0-9A-Z]{16}\b/],
  ['a Slack token (xox...)', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ['a Supabase secret key (sb_secret_...)', /\bsb_secret_[A-Za-z0-9_-]{10,}/],
  ['an edo API key (edo_...)', /\bedo_[0-9A-Za-z]{32,}/],
  ['a Resend API key (re_...)', /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{16,}/],
  ['a JWT', /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/],
]
const ASSIGNMENT = /(?<![A-Za-z0-9])(?:password|passwd|secret)\s*=\s*["']?([^\s"'`<>${}()[\],;]{4,})(?=$|[\s"'`;,)\]}])/i
const PLACEHOLDER = /^(?:process|os\.|env|getenv|config|your|example|changeme|x{3,}|\*+|\.{3})/i
const ALLOW = /edo:allow-secret\s*(?:-->|\*\/)?\s*$/

/** Returns one issue per line that looks like a credential. The secret itself is never echoed. */
export function scanText(file: string, text: string): Issue[] {
  const issues: Issue[] = []
  text.split(/\r?\n/).forEach((line, i) => {
    if (ALLOW.test(line)) return
    let what = RULES.find(([, re]) => re.test(line))?.[0]
    if (!what) {
      const m = ASSIGNMENT.exec(line)
      if (m && !PLACEHOLDER.test(m[1] ?? '')) what = 'a password/secret assignment with a literal value'
    }
    if (what) {
      issues.push({ file, path: `L${i + 1}`, message: `looks like ${what}; remove it, or end the line with "edo:allow-secret" if it is intentional` })
    }
  })
  return issues
}

/** Scans lesson.md, quiz.yaml and html/* of one lesson directory. */
export async function scanLessonDir(dir: string): Promise<Issue[]> {
  const files = ['lesson.md', 'quiz.yaml']
  try {
    for (const f of await readdir(join(dir, 'html'), { recursive: true })) {
      if (f.endsWith('.html')) files.push(`html/${f}`)
    }
  } catch {}
  const issues: Issue[] = []
  for (const file of files) {
    try {
      issues.push(...scanText(file, await readFile(join(dir, file), 'utf8')))
    } catch {}
  }
  return issues
}
