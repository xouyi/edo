# AGENTS.md

Instructions for AI coding agents (Claude Code, Codex, Antigravity, and others). Two parts:

1. [Installing edo for a user](#1-installing-edo-for-a-user): the project you are working in should get edo.
2. [Working on this repository](#2-working-on-this-repository): you are changing edo itself.

edo in one paragraph: agents write short lessons about the owner's code into `.edo/lessons/`; `edo push` uploads them to the
owner's self-hosted site (Nuxt + Supabase), where the owner reads, takes quizzes and asks a tutor; feedback returns with
`edo pull`. See [`README.md`](README.md).

---

## 1. Installing edo for a user

### Prerequisites

- Bun is installed (`bun --version`). The CLI does not run on Node.js. If Bun is missing, tell the user; do not install system
  software without asking.
- The CLI. **It is not published on npm yet** (until the owner publishes `@xouyi/edo`). Choose, in this order:
  1. `edo --version` already works: use it.
  2. Published: `bunx @xouyi/edo <command>` or `bun add -g @xouyi/edo`.
  3. From source (works today):
     ```bash
     git clone https://github.com/xouyi/edo.git ~/edo && (cd ~/edo && bun install)
     # then use:  bun ~/edo/cli/src/index.ts <command>     (below, `edo` means whichever form you have)
     ```
  Ask before cloning outside the user's project.

### Add edo to the project you are working in

Run from the project root. Nothing here prompts when the flags are given.

```bash
edo init --yes --agents claude,codex,antigravity --language en   # or only the agents the user uses
```

- `--language` is the language of the lessons (`tr` is the default); use the language the user speaks to you in.
- Optional: `--title "<name>"` and `--slug <kebab-case>`; they default to the folder name.
- Safe to re-run: existing files are kept; only the block between `<!-- edo:start -->` and `<!-- edo:end -->` in the agent's
  instruction file is rewritten.

Files that appear (locations come from [`skills/manifest.json`](skills/manifest.json)):

| Path | What |
| --- | --- |
| `.edo/config.yaml`, `.edo/backlog.md`, `.edo/state.json`, `.edo/lessons/` | edo's project folder; commit it |
| `.claude/skills/edo-*/` and `CLAUDE.md` block | Claude Code |
| `.agents/skills/edo-*/` and `AGENTS.md` block | Codex and Antigravity |

Connect to the user's site, only if the user gives you the site URL and an API key (Settings > API keys on their site). Prefer the
environment: with `EDO_SITE` and `EDO_API_KEY` exported, every command works and nothing is written to disk. Otherwise ask the user to run
`edo login` themselves (it prompts for the site and the key, hidden). `edo login --site <url> --key <key>` also works, but the key lands in shell history.

Verify:

```bash
edo status          # lists lessons; says "not logged in" or shows remote columns when logged in
edo validate        # exit 0 when every lesson is valid
```

Tell the user: edo is installed; which agents it was set up for; that they can now say "I didn't understand this, make a lesson";
that lessons are published only when they ask (`edo push`); and what is left for them (a site, if they have none).

Daily use, once installed: the skills `edo-lesson`, `edo-research`, `edo-backlog` and `edo-revise` tell you what to do. In short:
write under `.edo/lessons/<slug>/` only, run `edo validate <slug>` until it exits 0, and push only when asked.

### Hosting the site, if the user asks

Follow [`docs/SELF-HOSTING.md`](docs/SELF-HOSTING.md). Steps that need the human, which you must not do for them:

- creating the Supabase (and Vercel) accounts and projects,
- choosing the database password and the sign-in password (`edo site user add` reads it from a hidden prompt, so it needs a terminal),
- copying keys from the dashboards into `site/.env`,
- creating the API key in the site's Settings.

You can do: `cp site/.env.example site/.env` (the user fills it), `edo site setup --dry-run`, `edo site check`, running the site
locally, explaining errors using the troubleshooting table.

### Never

- Print, log, echo, or commit keys, tokens, passwords or connection strings. This includes `site/.env`, `EDO_API_KEY`,
  `EDO_DATABASE_URL`, `SUPABASE_SERVICE_KEY`, `ANTHROPIC_API_KEY`. Do not read `.env` files unless the user asks you to. Never put
  secrets into a lesson (`edo validate` blocks the common ones).
- Run `edo site setup` (without `--dry-run`) against a database before the user has said which database and said go ahead. It
  changes the database schema and the Data API settings. `--dry-run` is fine.
- Run `edo push` for lessons the user did not ask to publish. Writing a lesson is not permission to publish it, unless the project's
  instruction block says to push automatically.
- Pass secrets as command-line flags when an environment variable exists (`EDO_DATABASE_URL`, `EDO_API_KEY` are read from the
  environment); flags end up in shell history.
- Edit lessons outside `.edo/`, or rename a lesson folder (the slug is its identity on the site).

---

## 2. Working on this repository

### Layout

```
cli/               the `edo` command, Bun + TypeScript; published as @xouyi/edo
  src/index.ts       entry and command table; src/commands/*.ts one file per command; src/lib/*.ts helpers
  scripts/build.ts   bundles dist/edo.js and copies skills/ and migrations/ into cli/
  scripts/smoke.ts   packs, installs the tarball in an empty project, runs it
  test/              bun:test, spawns the real CLI against a fake site and a PGlite database
packages/format/   lesson format: zod schemas, parsers, content hash (used by cli and site)
skills/            agent skills + manifest.json + instructions.md (the block `edo init` inserts)
site/              Nuxt 4 app; its own project with its own bun.lock (NOT in the root workspace)
supabase/migrations/  SQL for the site's `edo` schema; applied by `edo site setup`
docs/              SPEC.md (contract between the parts), SELF-HOSTING.md, RELEASING.md
```

Read [`docs/SPEC.md`](docs/SPEC.md) first for how the parts fit together. When it and `packages/format` disagree, the schemas win.

### Commands

```bash
bun install && (cd site && bun install)      # once

bun run test                                  # format + CLI tests (also exercised: the built dist/edo.js)
bunx tsc -p cli/tsconfig.json                # CLI typecheck (bun run typecheck does every workspace)
(cd site && bun test)                        # site tests (PGlite migrations, server utils; no network)
(cd site && bun run typecheck)               # nuxt typecheck
bun run build:cli                            # cli/dist/edo.js, cli/skills/, cli/migrations/
bun run smoke:cli                            # pack + install + run the packed binary
bun run check                                # everything above, in CI order (about 2.5 minutes)
```

Run the CLI from source with `bun cli/src/index.ts <command>`.

### Rules that matter

- **Applied migrations are never edited.** Add a new `supabase/migrations/<YYYYMMDDHHMMSS>_<name>.sql` (later timestamp than all
  existing). No `begin`/`commit` in the file (the runner wraps each file in a transaction). Everything lives in schema `edo`, with
  row-level security; grant nothing to `anon`. Add a test beside `site/tests/*-migration.test.ts`.
- **Do not hand-edit generated or build output**: `cli/dist/`, `cli/skills/`, `cli/migrations/`, `cli/LICENSE` are git-ignored copies
  made by `bun run build:cli`. Edit `skills/` and `supabase/migrations/`.
- **One version.** `cli/package.json` `version` and `skills/manifest.json` `version` are always equal (a test and the build enforce it).
  `edo init` records the manifest version in `.edo/config.yaml`.
- **The CLI needs Bun** (`Bun.SQL`, `Bun.file`, `Bun.spawn`). Do not add Node-only shims. Use `Bun.SQL` through the global, not
  `import { SQL } from 'bun'`, so the bundle stays parseable by Node and prints the "needs Bun" message there.
- **No runtime dependencies in `cli/package.json`**: everything is bundled, so `yaml`, `zod` and `@edo/format` are devDependencies.
- **Skills and migrations are found** through `EDO_SKILLS_DIR` / `EDO_MIGRATIONS_DIR`, then the checkout (`skills/`,
  `supabase/migrations/`), then the folders shipped in the installed package (`cli/src/lib/paths.ts`).
- **Never print secrets.** Pass anything that may contain one through `scrub()` (`cli/src/lib/siteenv.ts`). Connection strings come from
  `EDO_DATABASE_URL`, never a flag.
- **Fixture mode (site only).** To work on the site without Supabase: `cd site && EDO_FIXTURE=1 SUPABASE_URL=http://127.0.0.1:1 SUPABASE_KEY=sb_publishable_placeholder bun run dev --port 3100`.
  It acts as one sample user with canned data and canned AI answers. It exists only in dev builds; `site/tests/fixture-guard.test.ts`
  keeps it out of production. Details in `site/README.md`.
- **Do not edit `packages/format/src`** casually: both the CLI and the site import it, and the site holds a copy (`file:../packages/format`)
  that needs `bun install` in `site/` after a change.

### Conventions actually followed

- TypeScript strict, ES modules, no semicolons, single quotes, two-space indent, local imports with `.ts` extensions (`.editorconfig`).
- Each CLI command file exports `usage` (string shown by `--help`) and `async run(argv): Promise<number>` returning the exit code.
  Arguments parse through `lib/args.ts` (strict; `--json` is implicit). Output goes through `emit(json, data, human)`:
  with `--json` the only thing on stdout is JSON.
- Errors for the user are `CliError` (exit 1) or `UsageError` (exit 2); `index.ts` prints them as `edo: <message>`.
- Prompts go to stderr, results to stdout. Commands that prompt must have a flag or environment path for non-interactive use,
  except `edo site user add` (password, deliberately interactive).
- CLI tests spawn the real CLI with a cleaned environment (`cli/test/helpers.ts`) and a fake site (`fakeSite()`); database tests use
  PGlite over a socket. No test touches the network.
- Docs are plain English, no emojis. Commands in docs must exist in `edo --help`; update the docs with the code.
