# edo

**Turn what you did not understand into lessons, and read them on your own site.**

When you build with an AI coding agent, things get done that you only half understand. edo closes that gap. It installs
skills into Claude Code, Codex and Antigravity that make the agent write short lessons about your own code into a `.edo/`
folder. `edo push` sends them to a private site that you host. There you spend an hour a day, mostly on a phone: reading,
watching the linked videos, answering quizzes with spaced repetition, and asking a Claude tutor about the lesson in front
of you. Whatever you mark as unclear goes back to the agent, which rewrites the lesson.

![Today: the lesson to continue, the review queue and the daily goal](docs/images/today.png)

| A lesson, written by your agent about your own code | The tutor answers from the lesson, your other lessons and the web |
| --- | --- |
| ![A lesson page with its outline, a diagram and code](docs/images/lesson.png) | ![The Ask tab beside the lesson](docs/images/ask.png) |

| Review with spaced repetition | Made for the phone | | |
| --- | --- | --- | --- |
| ![A review question with four choices](docs/images/review.png) | <img src="docs/images/phone-today.png" width="220" alt="Today on a phone"> | <img src="docs/images/phone-lesson.png" width="220" alt="A lesson on a phone"> | <img src="docs/images/phone-review.png" width="220" alt="Review on a phone"> |

The screenshots show the sample data of the site's fixture mode.

edo is self-hosted: you run the site yourself, on your own Supabase project, so your lessons and notes stay yours. By default
it is a closed, single-owner site; see [Accounts](#accounts).

## Quick start

You need [Bun](https://bun.sh) 1.3 or newer. The CLI uses Bun's built-in APIs and does not run on Node.js.

### Use edo in a project

The CLI package `@xouyi/edo` is **not on npm yet**: it is published once the owner runs the release in
[`docs/RELEASING.md`](docs/RELEASING.md). Until then, run it from a clone (this works today):

```bash
git clone https://github.com/xouyi/edo.git ~/edo && (cd ~/edo && bun install)
alias edo="bun $HOME/edo/cli/src/index.ts"     # put this in your shell profile
```

After it is published, skip the clone: `bunx @xouyi/edo <command>` or `bun add -g @xouyi/edo`.

```bash
cd ~/code/my-project
edo init --agents claude,codex,antigravity   # creates .edo/, installs the skills, adds an instruction block
edo login                                    # site URL + an API key from your site's Settings page
```

Then ask your agent, in your own words: "I didn't understand this, make a lesson" (or in Turkish, "bunu anlamadım, ders
hazırla"). It writes `.edo/lessons/<slug>/`, runs `edo validate`, and tells you it is ready:

```bash
edo push
```

Read it on the site. After you mark passages as unclear, tell the agent "process the feedback". It runs `edo pull`, rewrites the
lessons, and pushes new versions; the lesson shows up as "Updated". To learn a topic from scratch, make a folder for it, run
`edo init` there, and ask the agent to research the topic and make lessons.

You need a site to push to: that is the next track. Without one, `edo init`, `edo new`, `edo validate` already work locally.

### Host your own site

A Supabase project, one command to set up the database, optionally Vercel. The complete, numbered path, with where to find every
key and what to do when something fails, is [`docs/SELF-HOSTING.md`](docs/SELF-HOSTING.md). In short:

```bash
cp site/.env.example site/.env                          # fill it in; add EDO_DATABASE_URL too (the guide explains every variable)
edo site setup --env-file site/.env                     # applies the migrations, creates the edo schema, exposes it
edo site user add you@example.com --env-file site/.env  # your login; the password is typed at a hidden prompt
edo site check --env-file site/.env                     # read-only diagnosis
cd site && bun install && bun run dev                   # http://localhost:3000, or deploy to Vercel (Root Directory: site)
```

Sign in, create an API key under Settings, and give it to `edo login`.

### Using an AI agent to do this

[`AGENTS.md`](AGENTS.md) tells a coding agent how to install edo into your project and which steps need you. [`llms.txt`](llms.txt)
indexes the docs for LLMs.

## The loop

```mermaid
flowchart LR
  A["Agent writes a lesson<br/>into .edo/lessons/"] -->|edo push| B["Your private site"]
  B --> C["You read, watch,<br/>take the quiz"]
  C -->|"I didn't get this"| D["Feedback"]
  D -->|edo pull| E["Agent rewrites the lesson"]
  E -->|edo push| B
```

The project folder is the source of truth for lesson content. The site never edits a lesson; it only adds your progress,
notes, quiz answers and chat around it.

## What you get

| Part | What it is | Where |
| --- | --- | --- |
| CLI | The `edo` command: scaffolds `.edo/`, validates and scans lessons for secrets, pushes them, pulls your feedback | [`cli/`](cli/) |
| Skills | Lesson-writing instructions for the agent: `edo-lesson`, `edo-research`, `edo-backlog`, `edo-revise` | [`skills/`](skills/) |
| Site | Nuxt 4 + [ElfUI](https://github.com/xouyi/elfUI) + Supabase. Daily queue, lesson versions, YouTube videos, sandboxed interactive pages, quizzes with spaced repetition, a Claude tutor per lesson. Installable to the home screen | [`site/`](site/) |

The lesson format is defined once, in [`packages/format/`](packages/format/), and used by both the CLI and the site.
[`docs/SPEC.md`](docs/SPEC.md) explains how the parts fit together.

## CLI reference

Every command accepts `--json` and `--help`. Exit codes: 0 ok, 1 failure, 2 usage error.

| Command | Does |
| --- | --- |
| `edo init` | Creates `.edo/` and installs the skills for the chosen agents (`--agents claude,codex,antigravity`). Safe to re-run |
| `edo update` | Re-installs the skills from the CLI's bundled version |
| `edo login` | Stores the site URL and API key (in `~/.config/edo/config.json`, mode 0600) |
| `edo new <slug>` | Scaffolds a lesson from the template |
| `edo validate [slug...]` | Schema, file references, secret scan, live YouTube check (`--offline` skips it) |
| `edo status` | Local lessons against pushed state and the site: changed, unpushed, open feedback |
| `edo push [slug...]` | Validates, then uploads every lesson whose content hash differs. `--message` records what changed, `--dry-run` uploads nothing, `--offline` skips the YouTube check |
| `edo pull` | Writes open feedback into `.edo/feedback/` |
| `edo feedback resolve <id>...` | Marks feedback as handled on the site |
| `edo video check <url>...` | Checks that YouTube videos exist and prints title and channel |
| `edo site setup` | Site owner: applies the database migrations and exposes the schema (`--dry-run`, `--skip-expose`) |
| `edo site user add <email>` | Site owner: creates the owner's login |
| `edo site check` | Site owner: diagnoses the Supabase project and site configuration |

`EDO_SITE` and `EDO_API_KEY` override the stored login.

## The `.edo/` folder

```
.edo/
  config.yaml              project settings
  backlog.md               lesson candidates the agent noted while working
  state.json               push state per lesson, written by the CLI (committed)
  feedback/<lesson>.md     open feedback pulled from the site, written by the CLI
  lessons/
    <lesson-slug>/
      lesson.md            frontmatter + markdown body (CommonMark and GFM)
      quiz.yaml            optional quiz
      assets/              images and short clips referenced from the body
      html/                self-contained interactive pages listed in the frontmatter
```

A lesson takes at most 20 minutes; longer topics become several ordered lessons. Videos are YouTube links that
`edo validate` checks. Quiz question ids are permanent, because spaced-repetition history is keyed by them.

## Supported agents

`edo init` copies the skills and adds a short block to the agent's instruction file. Where they go comes from
[`skills/manifest.json`](skills/manifest.json):

| Agent | Skills | Instructions |
| --- | --- | --- |
| Claude Code | `.claude/skills/` | `CLAUDE.md` |
| Codex | `.agents/skills/` | `AGENTS.md` |
| Antigravity | `.agents/skills/` | `AGENTS.md` |

## Accounts

- `EDO_SIGNUP=closed` (the default): only e-mails in `EDO_ALLOWED_EMAILS` can use the site; there is no sign-up page. You create each login with `edo site user add`.
- `EDO_SIGNUP=open`: anyone can create an account at `/signup`, with e-mail confirmation required (account e-mails are sent through Resend). Password reset exists. `/terms` and `/privacy` are placeholder pages the host must write.
- An open site has per-account quotas, a bot check (Cloudflare Turnstile, `EDO_TURNSTILE_SITE_KEY`) and account deletion in Settings.
- Claude features use the server's `ANTHROPIC_API_KEY` only for the owner e-mails in `EDO_ALLOWED_EMAILS`. Every other user adds their own Claude API key in Settings, stored encrypted with `EDO_SECRET`.

Details and Supabase settings: [`docs/SELF-HOSTING.md`](docs/SELF-HOSTING.md#accounts).

## Security

- The site is private. Every route requires a session except the public pages (the landing page `/welcome`, `/login`, `/guide`, the
  password-reset and auth pages, `/terms`, `/privacy`; static text or auth forms, no data), and in the default closed mode the server
  checks the signed-in email against an allow-list on every request. There is no sign-up page unless you set `EDO_SIGNUP=open`.
- All tables live in a dedicated `edo` schema with row-level security. Nothing is granted to the anonymous role.
- API keys for the CLI are shown once and stored only as a SHA-256 hash with a short prefix.
- Before a lesson leaves your machine, `edo validate` and `edo push` scan it for credentials (private key blocks, common
  token prefixes, JWTs, literal `password=` assignments) and refuse to upload on a hit.
- The Claude API key stays on the server; AI features run on your own key and never reach the browser.
- Lesson markdown is sanitised, and interactive lesson pages render in a sandboxed iframe without `allow-same-origin`.

## Repository layout

```
cli/               the edo command (Bun + TypeScript)
skills/            lesson-writing skills and the agent manifest
packages/format/   lesson format: zod schemas, parsers, content hash
site/              the Nuxt app
supabase/          SQL migrations for the site's database
docs/              SPEC.md (how the parts fit), SELF-HOSTING.md, RELEASING.md
AGENTS.md          instructions for AI coding agents; CLAUDE.md points to it
```

## Development

```bash
bun install && (cd site && bun install)
bun run check         # tests, typecheck, CLI build and packed-binary smoke test, then the site's tests and typecheck
```

[`CONTRIBUTING.md`](CONTRIBUTING.md) has the individual commands, style, and how to add a migration or an agent.

## Status

Early development (version 0.1.0, not released). The CLI, the skills and the lesson format are tested end to end locally, and
the CLI package is verified by packing it, installing the tarball and running it. The site passes its tests and typecheck, and
has run against a real Supabase project with real lesson pushes. The Claude API features (tutor, AI grading, practice questions)
and a real Vercel deployment have not been verified yet. CI is configured in `.github/workflows/ci.yml`.

## License

[MIT](LICENSE). Copyright (c) 2026 Novatron Robotics.
