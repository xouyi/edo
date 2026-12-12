# edo site

Nuxt 4 + ElfUI (`@xouyi/elfui`) + Supabase. A private reading site: lessons arrive from the `edo` CLI over an
HTTP API (`/api/v1`), you read them on phone, tablet or desktop. Single owner, closed system. UI language: English.

## First deployment (Vercel + Supabase)

1. **Create a Supabase project** (supabase.com). From Project settings note: the project URL, the publishable key
   (`sb_publishable_...`), the secret key (`sb_secret_...`; legacy anon / service_role JWTs also work), and the
   database connection string (Connect -> direct connection).
2. **Apply the database**: `EDO_DATABASE_URL=<connection string> edo site setup`. It runs `supabase/migrations/*.sql` in
   order, creates the `edo` schema (all tables, row-level security, the `edo_push_version` function) plus the private
   `edo-assets` bucket, and exposes `edo` in the Data API.
3. **Create your login**: `SUPABASE_URL=... SUPABASE_SERVICE_KEY=... edo site user add you@example.com` (asks for the password).
4. **Disable public sign-ups**: Supabase dashboard -> Authentication -> Sign In / Providers -> turn off "Allow new users
   to sign up", leave every social provider off. There is no sign-up page in the site.
5. **Import the repo in Vercel**: Add New -> Project -> the GitHub repo, **Root Directory `site`**. Keep "Include source
   files outside of the Root Directory in the Build Step" enabled (the default): `@edo/format` is installed from
   `../packages/format`. Framework (Nuxt) and the Bun install are detected from `bun.lock`; `vercel.json` only pins
   `bun install --frozen-lockfile`.
6. **Set the environment variables** (Production, and Preview if you use it) before the first deploy:

   | Variable | |
   | --- | --- |
   | `SUPABASE_URL`, `SUPABASE_KEY` | project URL and publishable key. Read at build time into the public config: redeploy after changing |
   | `SUPABASE_SERVICE_KEY` | secret key, **server only**, read at runtime. Never expose it |
   | `EDO_ALLOWED_EMAILS` | comma-separated allow-list; every route rejects other sessions, an empty list lets nobody in |
   | `EDO_SECRET` | at least 32 random characters (`openssl rand -base64 32`). Seals practice questions into tokens; without it practice questions return a clear 503 |
   | `ANTHROPIC_API_KEY` | optional, server only. Open-answer grading, tutor, practice questions, refresher. Unset = AI features show a notice |
   | `EDO_CLAUDE_MODEL` | optional, default `claude-sonnet-5-5` |

7. **Deploy**, then verify: `SUPABASE_URL=... SUPABASE_SERVICE_KEY=... EDO_ALLOWED_EMAILS=... edo site check` (the `edo` schema
   is exposed, the bucket exists, public sign-ups are off, the allow-list is set).
8. Sign in at `/login`, open Settings, create an API key, then on your machine: `edo login` (site URL + key), `edo push`.

### Vercel limits to know

- **Push size: about 4.5 MB per request.** Vercel Functions reject larger request bodies with a platform 413 before the site
  sees them. Lessons whose files (images, ...) total more than about 4 MB cannot be pushed to a Vercel deployment: keep media
  small, or self-host (`node .output/server/index.mjs` has no such limit; the format allows 20 MB per file). A beta raises
  the limit to 20 MiB (Pro/Enterprise, Performance 4 GB memory, `VERCEL_SUPPORT_LARGE_REQUEST_BODY=1`).
- **No shared memory between instances.** Practice questions are sealed in a token (AES-256-GCM, keyed by `EDO_SECRET`, bound to your
  user id, valid one hour) instead of being remembered. The AI rate limits (20 chat messages and 60 other AI calls per
  10 minutes) are counted per instance, so the real limit is looser; fine for one owner.
- AI routes run under the default 300 s function duration; the tutor streams its answer.

## Local development

```sh
cp .env.example .env   # fill in the Supabase values (use a separate project or the same one), EDO_SECRET, ...
bun install
bun run dev          # http://localhost:3000
bun test             # PGlite migration tests + server utility tests (no network)
bun run typecheck
bun run build        # then: node .output/server/index.mjs
NITRO_PRESET=vercel bun run build   # Vercel output in .vercel/output (git-ignored)
```

The site is **not** part of the root Bun workspace: it has its own lockfile, and `@edo/format` is a copy installed from
`file:../packages/format`: after changing `packages/format`, run `bun install` again here.

## Design without Supabase (fixture mode)

```sh
EDO_FIXTURE=1 SUPABASE_URL=http://127.0.0.1:1 SUPABASE_KEY=sb_publishable_placeholder bun run dev --port 3100
```

The server then acts as one signed-in sample user ("sample@edo.test") and every `server/api/app/**` route runs against an
in-memory data set (`dev/fixture/`): one project, six lessons in varied states (unread, in progress, done, done with a newer
version, open feedback), quizzes of all three question types, due review cards and review history, an SVG asset, an
interactive HTML page and videos. The AI features answer with canned, streamed text. A "Fixture data" tab at the top of the
screen shows the mode is on. Add `EDO_FIXTURE_NO_AI=1` to see the site as if no API key were set (the AI notice and the self-grading fallback for open questions). Changes (progress, feedback, answers) live in memory until the dev server restarts.

- Active only when **both** `import.meta.dev` is true and `EDO_FIXTURE=1` is set in the dev server's environment. Every
  reference sits behind `import.meta.dev`, a build-time constant, so a production build contains none of the fixture code.
  Proof: `bash dev/verify-prod-build.sh` builds a copy of the site (never inside `site/`) with `EDO_FIXTURE=1` set and greps the
  output for the fixture marker strings; `bun test` (`tests/fixture-guard.test.ts`) keeps the source structure that makes this hold.
- The seams are `resolveSession` in `server/utils/session.ts` (the signed-in user and its in-memory `db`/`storage`, standing in
  for the Supabase clients) and `claudeSetup`/`edoSecret` in `server/utils/claude.ts` (the canned AI). Route code is not forked.
- The CLI API (`/api/v1`) is not available in fixture mode. Nuxt allows one dev server per project folder: to run this next to
  your normal one, use a second copy of the folder.

## Today page: daily goal and streak

`GET /api/app/today/stats?tz=<IANA zone>` (read-only, derived from `progress` and `quiz_reviews`, no schema change; pure
functions in `server/utils/today.ts`, tested in `tests/today.test.ts`). "Today" is the learner's calendar day in the zone the
browser sends. **Minutes today** = estimated reading minutes + review minutes (1 per question answered today):
a lesson finished today counts its full `minutes`; a lesson still being read and touched today counts `minutes x scroll
position`. It is an estimate (edo does not log reading sessions): a lesson started yesterday and continued today is credited
its whole position today. **Streak** = consecutive days with a finished lesson (`progress.finished_at`) or a review; today
without activity yet does not break it until the day is over. `GET /api/app/outline` lists all lessons for the command palette
(Ctrl/Cmd+K).

## Notes

- Every route except `/login` needs a session; `server/middleware/auth.ts` enforces this (and the allow-list) before any
  handler runs, and authenticates `/api/v1/*` by API key. Keys are stored as sha256 only.
- `bun test` verifies the migrations against PGlite with a small stub of Supabase's `auth`/`storage` schemas and roles, starting from the state `edo site setup` leaves (`edo` schema and `edo.schema_migrations`). It is
  not a substitute for running the migration on a real project once.
- Lesson HTML pages are fetched with the session and shown in `<iframe sandbox="allow-scripts" srcdoc>` (no `allow-same-origin`).
- The second migration (`20261206010000_review_scheduling.sql`) makes quiz cards
  stay unscheduled (`due_at` null) until their lesson is marked done, then the first review is due the next day.
- Quiz answers are graded on the server; correct answers reach the browser only after answering. Spaced repetition
  (`server/utils/srs.ts`) drives `/review`. The tutor keeps the lesson in a cached prompt prefix and is rate limited per user
  (20 chat messages and 60 other AI calls per 10 minutes, in memory, per instance).
