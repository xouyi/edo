# edo

Turn what you did not understand into lessons, and read them on your own site.

When you build with an AI coding agent, things get done that you only half understand. edo gives
the agent a skill for writing short lessons about them into a `.edo/` folder, a CLI that pushes
those lessons to a private site, and a site made for reading on a phone: daily queue, versions,
YouTube videos, interactive pages, quizzes with spaced repetition, and a Claude-powered tutor for
each lesson.

- `cli/`: the `edo` command
- `skills/`: lesson-writing skills for Claude Code, Codex and Antigravity
- `site/`: Nuxt 4 + [ElfUI](https://github.com/xouyi/elfUI) + Supabase
- `packages/format/`: the lesson format, shared by the CLI and the site
- [`docs/SPEC.md`](docs/SPEC.md): how the parts fit together

Status: early development.
