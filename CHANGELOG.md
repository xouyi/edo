# Changelog

All notable changes are listed here. The CLI and the skills bundle share one version number (see `docs/RELEASING.md`).
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### 0.1.0 (not released yet)

What exists:

- **CLI (`@xouyi/edo`)**: `init`, `update`, `login`, `new`, `validate`, `status`, `push`, `pull`, `feedback resolve`,
  `video check`, and the site owner's `site setup`, `site user add`, `site check`. Every command has `--json`.
  Built into one file (`dist/edo.js`) that carries the skills and the SQL migrations; requires Bun at runtime.
- **Skills**: `edo-lesson`, `edo-research`, `edo-backlog`, `edo-revise` for Claude Code, Codex and Antigravity, with the
  agent manifest in `skills/manifest.json`.
- **Lesson format** (`packages/format`): zod schemas, parsers, content hash, secret scan rules.
- **Site** (`site/`): Nuxt 4 + Supabase. Daily queue, lesson versions, videos, sandboxed interactive pages, quizzes with
  spaced repetition, a tutor agent with tools, feedback loop to the coding agent, API keys for the CLI, fixture mode for
  design work without Supabase. Single owner, closed system (allow-list).
- **Database**: three migrations in the `edo` schema (`init`, `review_scheduling`, `tutor_agent`), applied by `edo site setup`.
- **Docs**: README, `docs/SELF-HOSTING.md`, `docs/SPEC.md`, `docs/RELEASING.md`, `AGENTS.md`, `llms.txt`.
- **CI**: tests, typechecks, CLI build and a packed-binary smoke test on every push and pull request.
