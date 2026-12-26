# Changelog

All notable changes are listed here. The CLI and the skills bundle share one version number (see `docs/RELEASING.md`).
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## 0.1.2 - 2026-12-26

- Skills: `edo-lesson` and `edo-revise` now put the real code of every call they explain into the lesson (path and line range,
  both sides of HTTP, database and SDK calls), so the tutor can answer from it instead of guessing.
- **Changed, check your deployment**: sign-up is open by default. Set `EDO_SIGNUP=closed` to keep an invitation-only site
  (before, unset meant closed and `EDO_SIGNUP=open` opened it).
- Site: Terms and Privacy pages with real baseline text, naming the operator from `EDO_OPERATOR_NAME` / `EDO_CONTACT_EMAIL`;
  Vercel functions pinned to a region (`site/vercel.json`, default `dub1`).

## 0.1.1 - 2026-12-13

- First release published by the GitHub workflow (npm trusted publishing). No change to the CLI's behaviour.
- Docs: install from npm; the "not published yet" notices are gone.

## 0.1.0 - 2026-12-13

What exists:

- **CLI (`@xouyi/edo`)**: `init`, `update`, `login`, `new`, `validate`, `status`, `push`, `pull`, `feedback resolve`,
  `video check`, and the site owner's `site setup`, `site user add`, `site check`. Every command has `--json`.
  Built into one file (`dist/edo.js`) that carries the skills and the SQL migrations; requires Bun at runtime.
- **Skills**: `edo-lesson`, `edo-research`, `edo-backlog`, `edo-revise` for Claude Code, Codex and Antigravity, with the
  agent manifest in `skills/manifest.json`.
- **Lesson format** (`packages/format`): zod schemas, parsers, content hash, secret scan rules.
- **Site** (`site/`): Nuxt 4 + Supabase. Daily queue, lesson versions, videos, sandboxed interactive pages, quizzes with
  spaced repetition, a tutor agent with tools, feedback loop to the coding agent, API keys for the CLI, fixture mode for
  design work without Supabase.
- **Accounts**: closed by default (allow-list, no sign-up page). `EDO_SIGNUP=open` adds a hidden sign-up page at `/signup` with
  required e-mail confirmation, password reset (`/forgot`, `/reset`), and placeholder `/terms` and `/privacy` pages that the host
  must write. With open sign-up, `EDO_ALLOWED_EMAILS` names the owners, and every other account adds its own Claude API key in
  Settings (stored encrypted with `EDO_SECRET`); the server's `ANTHROPIC_API_KEY` serves owners only.
- **Account e-mails through Resend**: confirmation and password-reset e-mails are sent by the site through Resend, called from
  Supabase's Send Email hook (`RESEND_API_KEY`, `EDO_MAIL_FROM`, `EDO_MAIL_HOOK_SECRET`, optional `EDO_SITE_URL`).
- **Tutor**: web search and YouTube video finding (verified against YouTube's oEmbed endpoint), on whenever a Claude key is set;
  `EDO_TUTOR_WEB_SEARCH=0` turns them off.
- **Open sites**: per-account quotas with a Usage block in Settings, account deletion from Settings, Cloudflare Turnstile on the
  auth forms (`EDO_TURNSTILE_SITE_KEY`).
- **Releases**: pushing a tag `v<version>` publishes the CLI to npm (`.github/workflows/release.yml`).
- **Database**: six migrations in the `edo` schema (`init`, `review_scheduling`, `tutor_agent`, `accounts`, `chat_images_server_only`, `quotas`), applied by
  `edo site setup`.
- **Docs**: README, `docs/SELF-HOSTING.md`, `docs/SPEC.md`, `docs/RELEASING.md`, `AGENTS.md`, `llms.txt`.
- **CI**: tests, typechecks, CLI build and a packed-binary smoke test on every push and pull request.
