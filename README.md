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

## Use it in a project

```bash
bun install                                  # once, in this repo
alias edo="bun $PWD/cli/src/index.ts"        # until the CLI is published

cd ~/code/my-project
edo init --agents claude,codex,antigravity   # creates .edo/, installs the skills
edo login                                    # site URL + an API key from the site's Settings page
```

Then ask your agent: "bunu anlamadım, ders hazırla". It writes `.edo/lessons/<slug>/`, runs
`edo validate`, and `edo push` publishes it. After reading on the site, "geri bildirimleri işle"
makes the agent pull what you marked as unclear and revise the lesson.

## Run the site

See [`site/README.md`](site/README.md) for the full checklist. In short: create a Supabase
project, fill in `site/.env`, then

```bash
edo site setup --env-file site/.env       # creates the edo schema and tables, exposes the schema
edo site user add you@example.com --env-file site/.env
edo site check --env-file site/.env
```

and run it locally (`bun install && bun run dev` in `site/`) or import the repo in Vercel with
Root Directory `site`.

## Status

Early development. The CLI, the skills and the lesson format are tested end to end locally. The
site passes its tests, typecheck and a Vercel-preset build, but has not yet been run end to end
against a real Supabase project, the real Claude API or a real Vercel deployment.
