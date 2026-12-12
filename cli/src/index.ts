#!/usr/bin/env bun
import pkg from '../package.json'
import { CliError } from './lib/errors.ts'

// edo uses Bun APIs (Bun.sql, Bun.file, Bun.serve); say so plainly instead of failing with "Bun is not defined".
if (typeof Bun === 'undefined') {
  console.error('edo needs the Bun runtime (https://bun.sh); it does not run on Node.js.\nInstall Bun, then run: bunx @xouyi/edo <command>   or   bun add -g @xouyi/edo')
  process.exit(1)
}

interface Command {
  usage: string
  run: (argv: string[]) => Promise<number>
}

const commands: Record<string, () => Promise<Command>> = {
  init: () => import('./commands/init.ts'),
  update: () => import('./commands/update.ts'),
  login: () => import('./commands/login.ts'),
  new: () => import('./commands/new.ts'),
  validate: () => import('./commands/validate.ts'),
  status: () => import('./commands/status.ts'),
  push: () => import('./commands/push.ts'),
  pull: () => import('./commands/pull.ts'),
  feedback: () => import('./commands/feedback.ts'),
  video: () => import('./commands/video.ts'),
  site: () => import('./commands/site.ts'),
}

const HELP = `edo: turn what you did not understand into lessons

Usage: edo <command> [options]

  init                     create .edo/ here and install the agent skills
  update                   re-install skills from this CLI's bundled version
  login                    store the site URL and API key
  new <slug>               scaffold a lesson
  validate [slug...]       check lessons (schema, secrets, videos)
  status                   local vs. pushed lessons, open feedback
  push [slug...]           validate and upload changed lessons
  pull                     write open feedback to .edo/feedback/
  feedback resolve <id>... mark feedback as handled
  video check <url>...     check that YouTube videos exist
  site setup               apply the database migrations and expose the schema (--dry-run)
  site user add <email>    create the owner's login (password typed at a hidden prompt)
  site check               diagnose the Supabase project and site configuration

Every command accepts --json and --help. Exit codes: 0 ok, 1 failure, 2 usage error.`

async function main(argv: string[]): Promise<number> {
  const [name, ...rest] = argv
  if (!name || name === '--help' || name === '-h' || name === 'help') {
    console.log(HELP)
    return name ? 0 : 2
  }
  if (name === '--version' || name === '-v') {
    console.log(pkg.version)
    return 0
  }
  const load = commands[name]
  if (!load) throw new CliError(`unknown command "${name}" (see edo --help)`, 2)
  const cmd = await load()
  if (rest.includes('--help') || rest.includes('-h')) {
    console.log(cmd.usage)
    return 0
  }
  // "video check ..." has a sub-command word; "feedback" handles its own.
  if (name === 'video') {
    if (rest[0] !== 'check') throw new CliError('usage: edo video check <url>...', 2)
    rest.shift()
  }
  return cmd.run(rest)
}

const json = process.argv.includes('--json')
try {
  process.exitCode = await main(process.argv.slice(2))
} catch (e) {
  const message = e instanceof Error ? e.message : String(e)
  const exit = e instanceof CliError ? e.exit : 1
  if (json) console.log(JSON.stringify({ ok: false, error: message }))
  else console.error(`edo: ${message}`)
  process.exitCode = exit
}
