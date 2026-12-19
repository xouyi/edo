# edo specification

edo turns "I let the AI do it but did not really understand it" into short lessons, and puts
them on a private site that is comfortable to read on a phone. One hour a day on the site
replaces reading markdown files in a code editor.

This document is the contract between the parts of the repo. `packages/format` is the
executable form of sections 2 and 5: when this text and the zod schemas disagree, the schemas win.

## 1. Parts

| Path               | What it is                                                                 |
| ------------------ | -------------------------------------------------------------------------- |
| `packages/format/` | Zod schemas, parsers, content hash. Imported by the CLI and the site.      |
| `cli/`             | `edo` command (Bun + TypeScript), published as `@xouyi/edo`. Scaffolds `.edo/`, validates, pushes, administers the site's database. Needs Bun at runtime. |
| `skills/`          | Agent skills that write lessons, plus the manifest that says where each coding agent wants them. |
| `site/`            | Nuxt 4 + ElfUI + Supabase. Reading, video, quiz, spaced repetition, chat.  |
| `supabase/`        | SQL migrations for the site's database (four so far; `edo site setup` applies them). |

Flow: a coding agent (Claude Code, Codex, Antigravity) follows a skill and writes a lesson into
`.edo/lessons/` → `edo push` validates it and uploads it → the site stores it as a new version →
the learner reads it and leaves feedback → `edo pull` brings the feedback back → the agent revises
the lesson → `edo push` again.

**The project folder is the single source of truth for lesson content.** The site never edits a
lesson. It only adds things around it (progress, feedback, quiz state, chat).

Every topic is a project: a folder with `.edo/` in it. A codebase is a project; "learn Raft from
scratch" is also a project, in its own folder, with `kind: research` lessons.

## 2. `.edo/` layout

```
.edo/
  config.yaml              project settings (projectConfigSchema)
  backlog.md               lesson candidates the agent noted while working
  state.json               push state per lesson, written by the CLI (committed)
  feedback/<lesson>.md     open feedback pulled from the site, written by the CLI
  lessons/
    <lesson-slug>/
      lesson.md            frontmatter (lessonFrontmatterSchema) + markdown body
      quiz.yaml            optional (quizSchema)
      assets/              images and short clips referenced from the body
      html/                self-contained interactive pages listed in frontmatter `html`
```

Rules:

- Slugs are kebab-case (`SLUG_RE`). The lesson slug is its directory name and never changes:
  it is the lesson's identity on the site.
- `lesson.md` is plain CommonMark + GFM (tables, task lists, fenced code with a language tag).
  No MDX, no custom directives, so it reads fine anywhere. Images use relative paths:
  `![alt](assets/flow.png)`.
- A lesson takes at most 20 minutes (`minutes`). Longer topics are split into several lessons
  ordered with `order`.
- Videos are YouTube links in frontmatter `videos`. They must exist: `edo validate` checks each
  one against YouTube's oEmbed endpoint and fails on any that does not resolve.
- `html/*.html` pages are single self-contained files (inline CSS and JS, no external requests).
  The site shows them in a sandboxed iframe.
- Quiz question `id`s are permanent. Spaced-repetition state is keyed by them, so editing a
  prompt keeps the learner's history but renaming an id resets it.
- Allowed file types and size limits: `CONTENT_TYPES`, `MAX_FILE_BYTES`, `MAX_LESSON_BYTES`.

`state.json`:

```json
{ "lessons": { "<slug>": { "contentHash": "<sha256>", "version": 3, "pushedAt": "<ISO date>" } } }
```

`feedback/<lesson>.md` is regenerated on every `edo pull` and deleted when nothing is open.
It lists each open item with its id, kind, the quoted lesson text and the learner's comment, in a
form an agent can read and act on.

## 3. CLI

Global config (site URL and API key) lives in `~/.config/edo/config.json` with mode 0600, never
in the project. `EDO_SITE` and `EDO_API_KEY` override it.

| Command                       | Does                                                                |
| ----------------------------- | ------------------------------------------------------------------- |
| `edo init`                    | Creates `.edo/`, installs skills for the chosen agents, patches agent instruction files. Safe to re-run. |
| `edo update`                  | Re-installs skills and instruction snippets from the CLI's bundled version. |
| `edo login`                   | Stores site URL and API key after checking them with `GET /me`.     |
| `edo new <slug>`              | Scaffolds `lessons/<slug>/lesson.md` from the template. Takes only the slug; the author edits the frontmatter. |
| `edo validate [slug...]`      | Schema, file references, secret scan, live video check. Exit 1 on any issue. |
| `edo status`                  | Local lessons vs. pushed state vs. site (changed, unpushed, open feedback). |
| `edo push [slug...]`          | Validates, then uploads every lesson whose hash differs from the site's. `--message "<note>"` records what changed; `--dry-run` uploads nothing. |
| `edo pull`                    | Writes open feedback into `.edo/feedback/`.                         |
| `edo feedback resolve <id>...`| Marks feedback as handled on the site.                              |
| `edo site setup`               | Site owner only. Applies the SQL migrations (`supabase/migrations/` in a checkout, `migrations/` in the npm package) to the Supabase database (schema `edo`, tracked in `edo.schema_migrations`, one transaction per file) and exposes the schema to the Data API. Reads `EDO_DATABASE_URL`, never a flag. `--dry-run`, `--skip-expose`. |
| `edo site user add <email>`    | Site owner only. Creates a confirmed login through the Auth admin API; the password is typed at a hidden prompt. |
| `edo site check`               | Site owner only. Read-only diagnosis of the Supabase project and site configuration. |
| `edo video check <url>...`    | Prints title and channel for each URL, exit 1 if any does not exist. For agents to verify links before writing them into a lesson. |

Every command supports `--json` and `--help` for machine-readable output, because agents call the CLI.
Exit codes: 0 ok, 1 validation or remote failure, 2 usage error.

Secret scan: before a lesson leaves the machine, `validate` and `push` search `lesson.md`,
`quiz.yaml` and `html/*` for things that look like credentials (private key blocks, common token
prefixes such as `sk-`, `ghp_`, `AKIA`, `xox`, JWTs, `password=`/`secret=` assignments with
literal values). A hit is an error unless the line ends with the comment `edo:allow-secret`.

## 4. Skills and agent integration

`skills/` holds agent-neutral skill folders (`<name>/SKILL.md` plus reference files) and one
manifest, `skills/manifest.json`, that tells the CLI where each agent expects them:

```json
{
  "version": "0.1.0",
  "skills": ["edo-lesson", "edo-research", "edo-backlog", "edo-revise"],
  "instructions": "instructions.md",
  "agents": {
    "claude": { "skillsDir": ".claude/skills", "instructionsFile": "CLAUDE.md" },
    "codex": { "skillsDir": ".agents/skills", "instructionsFile": "AGENTS.md" },
    "antigravity": { "skillsDir": ".agents/skills", "instructionsFile": "AGENTS.md" }
  }
}
```

`edo init` copies every skill folder to `<skillsDir>/<skill>/` for each chosen agent and inserts
`skills/instructions.md` into `instructionsFile` between the markers `<!-- edo:start -->` and
`<!-- edo:end -->` (creating the file if needed, replacing the block if present, touching nothing
else). If an agent has no skill mechanism, `skillsDir` is `null` and its instructions block tells
it to read the skill files from `.edo/skills/`, where the CLI then copies them. The CLI treats
the manifest as data: adding an agent means editing the manifest, not the CLI.

Where the files come from: `EDO_SKILLS_DIR`, else the repository's `skills/` (a checkout), else the `skills/` folder shipped in the
npm package (a build copy made by `bun run build:cli`). The manifest `version` equals the CLI version, and `edo init` / `edo update`
record it as `skills:` in `.edo/config.yaml`.

Skills:

- `edo-lesson`: write a lesson about something in the current codebase. Holds the house style
  so the user never has to repeat it.
- `edo-research`: research a topic from scratch on the web and write a short series of lessons.
- `edo-backlog`: note lesson candidates in `.edo/backlog.md` during normal work, and turn
  backlog entries into lessons on request.
- `edo-revise`: run `edo pull`, read `.edo/feedback/`, revise the lessons, resolve the feedback,
  push.

## 5. HTTP API (CLI → site)

Base path `/api/v1`. Auth: `Authorization: Bearer edo_<key>`. Errors: non-2xx with `ApiError`.
Types and schemas are in `packages/format/src/schema.ts`.

| Method and path                                        | Body                         | Response              |
| ------------------------------------------------------ | ---------------------------- | --------------------- |
| `GET /me`                                              |                              | `MeResponse`          |
| `PUT /projects/:project`                               | `projectUpsertSchema` (JSON) | `{ slug }`            |
| `GET /projects/:project/lessons`                       |                              | `ListLessonsResponse` |
| `POST /projects/:project/lessons/:lesson/versions`     | multipart, see below         | `PushLessonResponse`  |
| `GET /projects/:project/feedback?status=open\|all`     |                              | `ListFeedbackResponse`|
| `POST /feedback/:id/resolve`                           |                              | `{ ok: true }`        |

Push is `multipart/form-data`: a `manifest` field holding `lessonManifestSchema` as JSON, and one
file part per entry of `manifest.files`, with the part's field name equal to the entry's `path`.
The server:

1. validates the manifest, checks every listed file is present and its sha256 and size match;
2. uses `contentHash` only as an identity, never as proof of integrity: when it equals the latest
   version's hash it answers `{ created: false }` with that version and stores nothing;
3. otherwise stores the files in the private storage bucket under
   `<user>/<project>/<lesson>/<sha256><ext>` (content-addressed, so unchanged files are not
   re-uploaded across versions), inserts version `latest + 1`, and syncs quiz cards by question id.

404 for an unknown project (the CLI calls `PUT /projects/:project` first). 413 over the limits.

## 6. Site

- Private. Supabase Auth with e-mail + password. Every route except the public pages (`/welcome`, `/login`, `/guide`, `/terms`,
  `/privacy`, `/forgot`, `/reset`, `/auth/*`, and `/signup` when open; static text or auth forms) and `/api/public/*` requires a
  session; `server/middleware/auth.ts` enforces this before any handler, and authenticates `/api/v1/*` by API key.
- Accounts: see "Accounts" below.
- API keys: created and revoked in Settings. Shown once, stored as a sha256 hash plus a short
  prefix, format `edo_<32+ random base62 chars>`. Each key has a name and a last-used time.
- Every table has row-level security: a user sees only their own rows. API-key requests run
  server-side with the service role and always filter by the key's owner.
- AI features call the Claude API from server routes only, with `ANTHROPIC_API_KEY` from the server environment (model
  `EDO_CLAUDE_MODEL`). The key never reaches the browser. Without a key the AI features show a notice and quizzes self-grade.
- The tutor (Ask tab on a lesson) is an agent with tools, not a plain chat. Through the signed-in user's row-level-security client
  it can search and read the user's other lessons, save a note or request a new lesson (both written to `feedback`, so `edo pull`
  delivers them to the coding agent), and show one practice question (sealed with `EDO_SECRET`). Messages can quote lesson passages
  and carry up to four images (stored in the private `edo-assets` bucket under `<user>/chat/`). Answers stream as NDJSON events.
  Anthropic web search and YouTube video finding are on whenever a Claude key is set; `EDO_TUTOR_WEB_SEARCH=0` turns them off. Details: `site/README.md`.
- Lesson HTML pages and markdown are untrusted input: markdown is sanitised, HTML pages render in
  `<iframe sandbox="allow-scripts">` without `allow-same-origin`.
- Fixture mode: with `EDO_FIXTURE=1` in a dev server (never in a production build) the site acts as one sample user over in-memory
  data and canned AI answers, so the UI can be worked on without Supabase.

### Accounts

- Access mode. One server variable, `EDO_SIGNUP`: `open` (default; unset or any other value) or `closed`.
  - `closed`: only e-mails in `EDO_ALLOWED_EMAILS` may use the site; an empty list means nobody. There is no
    `/signup` (404) and the UI never offers sign-up. Logins are created with `edo site user add <email>`.
  - `open`: anyone can create an account at `/signup`; any account with a confirmed e-mail address may use the
    site. `EDO_ALLOWED_EMAILS` then names the owners, the only accounts that use the server's `ANTHROPIC_API_KEY`.
- One access rule, a pure function (`decideAccess`: mode, allow-list, e-mail, confirmed -> allowed with an
  `owner` flag, or denied with a reason `invitation-only` / `unconfirmed` / `no-email`). It is applied by the
  server middleware, by session resolution and by the API-key path. An unknown mode is `closed`; an
  unconfirmed e-mail is denied in both modes; confirmation and existence of the account are checked with the
  service role (cached for a minute). The browser learns only whether sign-up is open.
- Account e-mails are written by the site and sent through Resend: Supabase's Send Email hook posts each one to
  `POST /api/public/auth/email-hook` (signature checked, Standard Webhooks), configured with `RESEND_API_KEY`,
  `EDO_MAIL_FROM`, `EDO_MAIL_HOOK_SECRET`. Without them Supabase's own sender and templates are used.
- E-mail confirmation is required. Links in the e-mails go to `/auth/confirm`, which verifies the
  token on the server (`verifyOtp`, token-hash flow) and sets the session. Password reset: `/forgot` (always
  the same answer), `/reset`; change password and "sign out everywhere" are in Settings. Passwords have a
  minimum of 12 characters. `/terms` and `/privacy` carry a baseline text and name the operator from `EDO_OPERATOR_NAME` / `EDO_CONTACT_EMAIL`.
- Claude costs: every account brings its own Claude API key (Settings -> AI). The key is checked with a free
  call, encrypted with AES-256-GCM under a key derived from `EDO_SECRET` with the user id as associated data,
  and stored in `edo.user_ai_keys`. The browser can read only the last four characters and the date; the
  ciphertext is readable by the server alone. The server key serves owner accounts only. Without a key,
  AI features show "Add your Claude API key in Settings".
- Row-level security: besides `user_id = auth.uid()`, rows that reference a lesson or a quiz card must
  reference the user's own.
- Quotas: accounts that are not owners are limited (projects, lessons, versions per lesson, stored bytes, active keys, open
  feedback, chat messages per lesson); a refusal is HTTP 413 `quota_exceeded`. A push is checked inside the database under a
  per-account lock.
- Account deletion: Settings -> Delete account, password asked again. The account's Storage files are removed first, then the
  auth user; every table cascades from `auth.users`.
- Bot check: with `EDO_TURNSTILE_SITE_KEY` the auth forms show Cloudflare Turnstile and pass its token to Supabase, which
  verifies it.
- Not built: data export. Details for all of the above: `site/README.md`.

### Data

All tables and functions live in the Postgres schema `edo`, not `public`; every Supabase client
uses `db: { schema: 'edo' }`. `anon` has no privileges there at all. Migration files run once each,
in name order, one transaction per file, and are never edited after being applied. `edo site setup` records them in
`edo.schema_migrations`. The six migrations: `20261206000000_init.sql` (schema, tables, RLS, `edo_push_version`, the private
`edo-assets` bucket), `20261206010000_review_scheduling.sql` (quiz cards stay unscheduled until the lesson is marked done),
`20261212000000_tutor_agent.sql` (chat quotes, images and tool activity; chat image storage policies),
`20261213000000_accounts.sql` (per-user Claude key storage; rows may only reference the user's own lessons and cards),
`20261214000000_chat_images_server_only.sql` (no browser role may write to Storage; the server writes chat images),
`20261215000000_quotas.sql` (usage counting, the push with limits `edo_push_quota`, length limits on text the browser can write).

Data model (see `supabase/migrations`): `api_keys`, `projects`, `lessons`, `lesson_versions`
(frontmatter, body, quiz, files, content hash, version number), `progress`, `feedback`,
`quiz_cards` (one per question: due date, interval, ease, repetitions), `quiz_reviews`,
`chat_messages`, `user_ai_keys` (each account's own encrypted Claude key).

## 7. Distribution

The CLI is built into one file (`cli/dist/edo.js`, `bun build --target=bun`, shebang `#!/usr/bin/env bun`) that includes
`@edo/format`, `yaml` and `zod`; the package also ships `skills/` and `migrations/` copies. `docs/RELEASING.md` is the release
procedure; `bun run smoke:cli` installs the packed tarball into an empty project and runs it. Self-hosting is in `docs/SELF-HOSTING.md`.
