# edo site

Nuxt 4 + ElfUI (`@xouyi/elfui`) + Supabase. A private reading site: lessons arrive from the `edo` CLI over an
HTTP API (`/api/v1`), you read them on phone, tablet or desktop. Closed single-owner site by default; sign-up can be opened (see "Accounts and sign-up"). UI language: English.

## First deployment (Vercel + Supabase)

1. **Create a Supabase project** (supabase.com). From Project settings note: the project URL, the publishable key
   (`sb_publishable_...`), the secret key (`sb_secret_...`; legacy anon / service_role JWTs also work), and the
   database connection string (Connect -> direct connection).
2. **Apply the database**: `EDO_DATABASE_URL=<connection string> edo site setup`. It runs `supabase/migrations/*.sql` in
   order, creates the `edo` schema (all tables, row-level security, the `edo_push_version` function) plus the private
   `edo-assets` bucket, and exposes `edo` in the Data API.
3. **Create your login**: `SUPABASE_URL=... SUPABASE_SERVICE_KEY=... edo site user add you@example.com` (asks for the password).
4. **Disable public sign-ups** (only for a closed site, `EDO_SIGNUP=closed`): Supabase dashboard -> Authentication -> Sign In / Providers -> turn off
   "Allow new users to sign up", leave every social provider off. With `EDO_SIGNUP=closed` there is no sign-up page in the site.
   (Opening it later: see "Accounts and sign-up".)
5. **Import the repo in Vercel**: Add New -> Project -> the GitHub repo, **Root Directory `site`**. Keep "Include source
   files outside of the Root Directory in the Build Step" enabled (the default): `@edo/format` is installed from
   `../packages/format`. Framework (Nuxt) and the Bun install are detected from `bun.lock`; `vercel.json` pins the function region (`dub1`, Dublin: **change `regions` to the Vercel region nearest your Supabase project**, every page waits on the database) and
   `bun install --frozen-lockfile`.
6. **Set the environment variables** (Production, and Preview if you use it) before the first deploy:

   | Variable | |
   | --- | --- |
   | `SUPABASE_URL`, `SUPABASE_KEY` | project URL and publishable key. Read at build time into the public config: redeploy after changing |
   | `SUPABASE_SERVICE_KEY` | secret key, **server only**, read at runtime. Never expose it |
   | `EDO_ALLOWED_EMAILS` | comma-separated allow-list; every route rejects other sessions, an empty list lets nobody in |
   | `EDO_SIGNUP` | optional, `open` (default) or `closed`: see "Accounts and sign-up". Read at runtime |
   | `RESEND_API_KEY`, `EDO_MAIL_FROM`, `EDO_MAIL_HOOK_SECRET` | optional, server only: account e-mails through Resend, see "E-mail with Resend". `EDO_SITE_URL` (optional) fixes the address used in the links |
   | `EDO_OPERATOR_NAME`, `EDO_CONTACT_EMAIL` | who runs this site and how to reach them; shown on `/terms` and `/privacy`. Set both on an open site |
   | `EDO_TURNSTILE_SITE_KEY` | optional, the PUBLIC Cloudflare Turnstile site key; shows the bot check on the auth forms. See "Bot check" before setting it up |
   | `EDO_QUOTA_STORAGE_MB` | optional, stored data per non-owner account in MB (default 500). See "Quotas" |
   | `EDO_TRUST_PROXY` | not on Vercel. `1` only when you host behind your own reverse proxy that sets `X-Forwarded-For` (rate limits then count the visitor, not the proxy) |
   | `EDO_SECRET` | at least 32 random characters (`openssl rand -base64 32`). Seals practice questions into tokens; without it practice questions return a clear 503 |
   | `ANTHROPIC_API_KEY` | optional, server only. Open-answer grading, tutor, practice questions, refresher. Unset = AI features show a notice |
   | `EDO_CLAUDE_MODEL` | optional, default `claude-sonnet-5-5` |
   | `EDO_TUTOR_WEB_SEARCH` | optional, `0` turns the tutor's web search and video finding off (on whenever a Claude key is set; billed per search, see "The tutor") |

7. **Deploy**, then verify with `edo site check --env-file <your .env>` (the `edo` schema is exposed, the bucket exists, public
   sign-ups match `EDO_SIGNUP`, the allow-list is set, and on an open site the Resend variables are set). It needs `SUPABASE_URL`, `SUPABASE_KEY`, `SUPABASE_SERVICE_KEY` and `EDO_ALLOWED_EMAILS`.
   The full numbered path is in [`docs/SELF-HOSTING.md`](../docs/SELF-HOSTING.md).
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

## Accounts and sign-up

One server variable, `EDO_SIGNUP`, decides who can use the site. Unset or any value other than `closed` means `open`.

| | `closed` | `open` (default) |
| --- | --- | --- |
| Who may use the site | only the e-mails in `EDO_ALLOWED_EMAILS` (an empty list = nobody) | any account whose e-mail address is **confirmed** |
| `/signup` | does not exist (404, also for the sign-up API) | create an account: e-mail, password of 12+ characters, Terms and Privacy |
| Links to sign up | none anywhere | on the login and landing pages |
| `EDO_ALLOWED_EMAILS` means | the invitation list | the **owners**: the only accounts that use the server's `ANTHROPIC_API_KEY` |
| Forgot / change password | yes | yes |
| Claude key | the server key, for the owner | every account adds its own in Settings -> AI; owners use the server key until they do |

The rule is one pure function, `decideAccess` (`shared/utils/access.ts`, truth table in `tests/access.test.ts`), used by the server
middleware, `resolveSession`, the API-key path (the owner of a CLI key must still pass it) and the sign-up routes. An unknown mode value is
`closed`; an unconfirmed e-mail is denied in both modes; the account's confirmation state and existence are looked up with the service role
and cached for a minute. The browser learns one thing only: whether sign-up is open (`useSignupOpen`, set on the server per request). The
allow-list never leaves the server.

**Routes.** `/signup` (open only), `/login`, `/forgot`, `/reset`, `/auth/error`, `/terms`, `/privacy` are public pages; `GET /auth/confirm`
verifies the link in the account e-mails on the server (`verifyOtp` with `token_hash`, then sets the session cookies) and sends the
visitor to `/` (confirmation) or `/reset` (recovery); its destination never comes from the URL. `POST /api/public/auth/{signup,resend,recover}`
are rate limited per IP and per address (in memory, per server instance). `POST /api/public/auth/email-hook` is called by Supabase only
(signed; see "E-mail with Resend"). Auth pages answer with `Cache-Control: no-store` and
`X-Robots-Tag: noindex`. `recover` always gives the same answer, whether the address has an account or not.

**Claude keys.** Settings -> AI stores the account's own key: format check, a free verification call (listing models), then AES-256-GCM
under a key derived from `EDO_SECRET` with the user id as associated data, in `edo.user_ai_keys`. The browser can read only the last
four characters and the date (column-level grant); the ciphertext is read by the server alone. Without `EDO_SECRET` saving is refused. A key
is never logged or returned. Without any key (own, or the server's for owners) AI features show "Add your Claude API key in Settings".
Every Claude call picks the key per user (`server/utils/claude.ts`, `server/utils/aikey.ts`); clients are cached per key hash, 64 at most.

### Opening sign-ups later: checklist

1. **Database**: `EDO_DATABASE_URL=<connection string> edo site setup` applies every migration the database does not have yet. Run it
   before deploying new site code: pushes call the database function `edo_push_quota`. Safe to run on a live site.
2. **Supabase dashboard -> Authentication**
   - *Sign In / Providers*: turn **Allow new users to sign up** on; keep **Confirm email** on (the site also refuses unconfirmed accounts). Set
     **minimum password length to 12** (and, if you like, leaked-password protection and required character types).
   - *URL Configuration*: **Site URL** = the public address of the site (`https://edo.example.com`). Redirect URLs need no entry for the flow
     below (the links carry the token themselves), but add your address anyway if you use other auth features.
   - Optional but recommended: **Secure password change** (require recent sign-in) under Sign In / Providers.
3. **E-mail**: Supabase's built-in sender is for testing only (a handful of e-mails per hour, no guarantees). Follow "E-mail with Resend"
   below before inviting anyone.
4. **Abuse protection**: Authentication -> Rate Limits shows the limits Supabase enforces (e-mails per hour, sign-ups and sign-ins per IP);
   check them against your expected traffic. Add the bot check: see "Bot check (Cloudflare Turnstile)" below.
5. **Terms and Privacy**: `/terms` and `/privacy` carry a plain baseline text that matches what the software does (what is stored, which
   services receive data, limits, deletion). Set `EDO_OPERATOR_NAME` and `EDO_CONTACT_EMAIL` so they name you; read both pages and edit
   `app/pages/terms.vue` / `app/pages/privacy.vue` where your deployment differs (other providers, age limit, governing law). It is not
   legal advice: have it reviewed if you run the site for more than friends.
6. **Environment**: leave `EDO_SIGNUP` unset (or `open`), keep `EDO_ALLOWED_EMAILS` (now the owners), make sure `EDO_SECRET` is set, redeploy.
7. **Check**: sign up with a spare address, open the e-mail, confirm; sign out; "Forgot password?"; add a (test) Claude key in Settings. Check
   `/signup`, `/login`, `/welcome` render the sign-up links and `/api/app/me` still answers 401 without a session.

### E-mail with Resend

Account e-mails (confirm sign-up, reset password) are written by the site and sent through [Resend](https://resend.com). Supabase does not
send them: its **Send Email hook** posts each one to `POST /api/public/auth/email-hook`, the site checks the signature, builds the
message (`server/utils/mailer.ts`; the link goes to `/auth/confirm` with the token hash) and calls Resend's API. No SMTP settings and no
edited Supabase templates are needed. The hook needs an address Supabase can reach, so this works on a deployed site, not on `localhost`.

1. **Resend**: add and verify your domain (Domains -> Add Domain, then the DNS records it shows), and create an API key (API Keys;
   "Sending access" is enough). Without a verified domain Resend only delivers to your own address.
2. **Supabase dashboard -> Authentication -> Hooks -> Send Email hook**: type **HTTPS**, URL `https://<your site>/api/public/auth/email-hook`,
   generate the secret and copy it (`v1,whsec_...`), enable the hook.
3. **Environment** (Vercel: Project Settings -> Environment Variables), then redeploy:

   | Variable | |
   | --- | --- |
   | `RESEND_API_KEY` | the Resend key, `re_...` |
   | `EDO_MAIL_FROM` | sender on the verified domain: `edo <no-reply@your-domain.com>` |
   | `EDO_MAIL_HOOK_SECRET` | the secret from step 2, whole, including `v1,whsec_` |
   | `EDO_SITE_URL` | optional: the site's public address for the links. Unset = the address the hook was called on |

4. **Try it**: "Forgot password?" on `/login` with your own address. The e-mail should arrive from your sender and its button should open
   `/reset`. Resend -> Emails shows every message and why one bounced.

When it does not work, the server log says why (lines starting with `[mail]`), and Supabase shows the hook's answer under Logs -> Auth:

| Symptom | Cause |
| --- | --- |
| hook answers 503 "E-mail is not configured" | one of the three variables is missing in the running deployment (the log names it); redeploy after setting it |
| hook answers 401 "Invalid signature" | `EDO_MAIL_HOOK_SECRET` is not the secret of this hook (regenerated, or copied without the prefix), or the server clock is off by more than five minutes |
| hook answers 502, log `Resend answered 403 ...` | the domain in `EDO_MAIL_FROM` is not verified in Resend, or the key belongs to another domain |
| hook answers 502, log `Resend answered 401 ...` | wrong or revoked `RESEND_API_KEY` |
| sign-up says "Could not create the account right now" | the hook failed; Supabase refuses the sign-up when the e-mail cannot be sent. See the rows above |
| no e-mail, no hook call in the logs | the hook is not enabled, or its URL is not this site |

The hook is public by necessity and authenticated by its signature alone (Standard Webhooks: HMAC-SHA256 over id, timestamp and raw
body, five-minute window; nothing in the body is read before it verifies). A retry by Supabase reuses the webhook id as Resend's
idempotency key, so nobody gets the same e-mail twice. Addresses and tokens are never logged.

**Without Resend** (the three variables unset, hook off) Supabase sends the e-mails itself. Then set a custom SMTP server under
Authentication -> Emails -> SMTP Settings and change two templates, because the default `{{ .ConfirmationURL }}` does not work with
server-side sessions:

- **Confirm sign up**: `<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email">Confirm your e-mail address</a>`
- **Reset password**: `<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery">Choose a new password</a>`

To go back to a closed site: set `EDO_SIGNUP=closed` and redeploy. Existing accounts stay in Supabase but can no longer sign in
unless they are on the list; switch **Allow new users to sign up** off in the dashboard again.

### Bot check (Cloudflare Turnstile)

The site shows the check and carries its token; **Supabase verifies it**. The order matters, or everyone is locked out:

1. **Cloudflare dashboard -> Turnstile -> Add widget**: add the site's hostname (and `localhost` if you test locally), mode Managed. Copy
   the **Site Key** and the **Secret Key**.
2. Set `EDO_TURNSTILE_SITE_KEY` to the Site Key (the public one) and redeploy. It is read at runtime, no rebuild. Open `/login`: the check
   must be visible.
3. **Only then**, in the Supabase dashboard: Authentication -> Attack Protection -> enable **CAPTCHA protection**, provider Turnstile, paste the
   Secret Key, save. The secret lives only there.

With the variable set, the check appears on login, sign-up, forgot password, "send a new confirmation link", Settings -> change password and
Settings -> Delete account (every place that makes Supabase check a password or send an e-mail). Unset = no check anywhere. If CAPTCHA is on in
Supabase while the variable is unset or wrong, Supabase refuses every sign-in, sign-up, recovery and resend: switch CAPTCHA off in Supabase
to get back in. `edo site user add`, `edo login` and `edo push` are not affected (service key and API keys, no password sign-in).

### Quotas

Each account that is not an owner has limits: 20 projects, 300 lessons, 100 versions per lesson, 500 MB of stored data (lesson files and
text, chat messages and chat images; override with `EDO_QUOTA_STORAGE_MB`), 10 active API keys, 200 open feedback items and 2000 chat
messages per lesson. The numbers are constants in `server/utils/quota.ts`; there are no per-user overrides. A push over a limit is refused
with HTTP 413 `quota_exceeded` and a message with the limit and the current use, which `edo push` prints. Owners (`EDO_ALLOWED_EMAILS`) have no
limits. Settings -> Usage shows the numbers.

Pushes are checked before any file is uploaded and again inside the database under a per-account lock (`edo_push_quota`), so parallel
pushes cannot both take the last slot. Counts for keys, feedback and chat messages are checked by the server routes only: someone who
talks to the Data API directly can exceed those counts, but every row they can write has a length limit in the database.

### Deleting an account

The user does it in Settings -> Delete account (the password is asked again). `DELETE /api/app/account` checks the password, deletes
everything the account stored in the `edo-assets` bucket under `<user id>/`, then deletes the auth user; every table in `edo` cascades from
`auth.users`, so lessons, progress, chats, API keys and the stored Claude key go with it. If the Storage cleanup fails nothing is deleted
and the request can be repeated. Five attempts per 15 minutes per account. Lessons stay in the user's own `.edo/` folders. The account
lookup cache is per server instance (60 s), so on a multi-instance host a deleted account can look alive on another instance for up to a
minute; its data is already gone.

Not built: data export.

## The tutor (Ask)

The lesson page has an Ask tab: a streaming chat that is an agent, not just a Q&A box. Code: `server/utils/tutor.ts` (prompt, messages,
tool loop), `server/utils/tutortools.ts` (tools), `server/utils/chatimages.ts`, routes under `server/api/app/lesson/[project]/[lesson]/chat*`,
UI in `app/components/LessonChat.vue` and `app/components/chat/`.

- **Tools** (all through the signed-in user's row-level-security client, additionally filtered by `user_id`; never the service role):
  `search_lessons` and `read_lesson` look through your other lessons, `save_note` and `request_lesson` write feedback for the coding agent
  (same `feedback` table and shape as text-selection feedback; a lesson request is a `request` row whose comment starts with
  `[New lesson requested]`, so `edo pull` delivers it unchanged), `quiz_me` shows one practice question in the chat (sealed token, graded
  by the practice-answer route). Saved notes show a chip with Undo, built from the real tool result.
- **Quotes and images.** Several passages of the lesson can be attached to a message (sent as their own block, not pasted into the text);
  clicking a quote scrolls the lesson to it. Up to four images per message (picker, paste, drop): the browser shrinks them (longest side
  1568 px, WebP/JPEG, metadata dropped), the server checks the magic bytes and stores them in `edo-assets` under `<user>/chat/<lesson>/`
  (migration `20261212000000_tutor_agent.sql`), served back through `/chat/image/<key>`. "Clear chat" deletes them too.
- **Stream.** `POST .../chat` answers with NDJSON events: `start`, `delta`, `tool_start`, `tool_result`, `done` or `error`. JSON body, or
  `multipart/form-data` (`payload` JSON field plus `image` files) when images are attached.
- **Limits.** 20 chat requests per 10 minutes per user, 12 messages of history, at most 6 model calls and 6000 output tokens per turn (the
  last call is made with tools switched off, so the reader still gets an answer), at most one question and three notes per turn, 100 s
  wall clock, the call is aborted when the tab goes away. Message content and keys are never logged.
- **Model settings.** `claude-sonnet-5-5` (`EDO_CLAUDE_MODEL`), adaptive thinking by default, `output_config.effort: medium` (tool use over a
  few steps; plain chat would be fine at `low`), `tool_choice` left on auto (forced tool use is rejected by this model), strict tool schemas,
  prompt caching: the lesson is the last block of the system prompt (`cache_control`) and the conversation is cached between the calls of
  one turn (top-level `cache_control`).
- **Web search (on by default).** Whenever a Claude key is set the tutor gets `web_search_20260209` (max 3 searches per turn, `pause_turn`
  continued by the loop) for what the lesson and your other lessons cannot answer; the system prompt says: lesson first, then your lessons,
  then the web, say when the web was used, treat web content as untrusted. The sources are listed under the answer and stored with the message
  (`activity` jsonb). `EDO_TUTOR_WEB_SEARCH=0` turns it off (`find_videos` needs it too). **Cost:** Anthropic bills each search on
  top of the tokens (check the current web search price), and the result pages add input tokens; web search may also have to be enabled for your
  organisation in the Anthropic Console.
- **Finding videos.** `find_videos(topic)`: a separate Claude call with web search restricted to youtube.com collects candidate URLs (only URLs
  from the search *results* count, never ones the model typed), then the **server** checks each one against YouTube's oEmbed endpoint
  (`https://www.youtube.com/oembed`, fixed host, 6 s timeout, same check as the CLI: 200 = exists and embeddable) and drops the rest; at most
  three verified videos come back (`server/utils/videos.ts`). They render as video cards (same component as the lesson reader: a local
  placeholder, YouTube is contacted only on tap) with title, channel and a one-line reason; **Suggest for this lesson** saves a `request` note
  (`[Video suggested] title url ...`) for the coding agent, with the chip and Undo. One call costs one more model call plus up to 2 searches.
  Cards and sources are saved in `chat_messages.activity`, so they survive a reload.
- **Fixture mode.** The canned Claude reacts to the wording: "what should I read next" runs search + read, "tell my agent this is unclear"
  saves a note (try Undo), "quiz me" shows a question, "new lesson" requests one, an attached image is acknowledged.
  "Look it up on the web" gives a web answer with sources; "find me a video" runs `find_videos` with a stubbed oEmbed check (no network:
  of five candidates a dead one and a non-YouTube one are dropped, three verified cards remain, with "Suggest for this lesson").
  `EDO_FIXTURE_EMPTY=1` starts the fixture as a brand-new account (no project, lesson or review) to look at the empty states.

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

- Every route needs a session except the public pages (`/welcome`, `/login`, `/guide`, `/terms`, `/privacy`, `/forgot`, `/reset`,
  `/auth/*`, `/signup` when open) and `/api/public/*`; `server/middleware/auth.ts` enforces this (and the access rule) before any
  handler runs, and authenticates `/api/v1/*` by API key. Keys are stored as sha256 only.
- `bun test` verifies the migrations against PGlite with a small stub of Supabase's `auth`/`storage` schemas and roles, starting from the state `edo site setup` leaves (`edo` schema and `edo.schema_migrations`). It is
  not a substitute for running the migration on a real project once.
- **Videos (`YoutubeEmbed.vue`).** Nothing is requested from YouTube until the learner taps play (the placeholder is drawn locally, no
  thumbnail). The tap loads `youtube-nocookie.com/embed/<id>` with `autoplay=1&playsinline=1` and `allow="autoplay; ..."`, so the tap
  starts playback, and with `referrerpolicy="strict-origin-when-cross-origin"` on the iframe (the site-wide header is
  `Referrer-Policy: same-origin`; without the attribute YouTube gets no Referer and shows "Error 153"). Cause of the reported
  "the YouTube embed thing comes up": on iPhones the tap does not carry into the cross-origin frame and, without `playsinline=1`, playback
  opens the native full-screen player; the old card had neither a way to notice it nor a way out. The card now listens to the player's
  IFrame API events (`enablejsapi=1`, postMessage): it asks the player to play once it is ready, shows "press the play button in the
  player" if nothing started after 3.5 s, and when YouTube reports that the video cannot be embedded (101/150/153) or is gone (100) it
  replaces the player with a message and "Watch on YouTube". Every card also has a "Watch on YouTube" link.
- Lesson HTML pages are fetched with the session and shown in `<iframe sandbox="allow-scripts" srcdoc>` (no `allow-same-origin`).
- The second migration (`20261206010000_review_scheduling.sql`) makes quiz cards
  stay unscheduled (`due_at` null) until their lesson is marked done, then the first review is due the next day.
- Quiz answers are graded on the server; correct answers reach the browser only after answering. Spaced repetition
  (`server/utils/srs.ts`) drives `/review`. The tutor keeps the lesson in a cached prompt prefix and is rate limited per user
  (20 chat messages and 60 other AI calls per 10 minutes, in memory, per instance).
