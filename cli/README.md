# @xouyi/edo

The `edo` command line. edo turns "I let the AI do it but did not really understand it" into short lessons: coding agents
(Claude Code, Codex, Antigravity) write lessons about your own code into a `.edo/` folder, `edo push` sends them to **your own
self-hosted site**, where you read, take quizzes with spaced repetition, and ask a Claude tutor. Feedback you leave comes back
with `edo pull`, and the agent rewrites the lesson.

edo has no hosted service: you run the site yourself (Nuxt + Supabase). This package is only the CLI, the agent skills and the
database migrations for that site.

## Requirements

[Bun](https://bun.sh) 1.3 or newer. The CLI uses Bun's built-in Postgres client and file APIs, so it **does not run on Node.js**
(running it with `node` prints an explanation). You can install it with npm or Bun, but Bun must be on the machine.

## Install

```bash
bunx @xouyi/edo --help          # run without installing
bun add -g @xouyi/edo           # or install the `edo` command globally
edo --version
```

## Five minutes

```bash
cd ~/code/my-project
edo init --agents claude,codex,antigravity   # creates .edo/, installs the skills, adds an instruction block
edo login                                    # site URL + an API key from the site's Settings page
```

Then tell your agent, in your own words: "I didn't understand this, make a lesson". It writes `.edo/lessons/<slug>/`, runs
`edo validate`, and tells you it is ready:

```bash
edo push                                     # validate, scan for secrets, upload what changed
```

Read the lesson on your site. When you mark passages as unclear, tell the agent "process the feedback": it runs `edo pull`,
rewrites the lessons and pushes new versions.

No site yet? Follow [Self-hosting](https://github.com/xouyi/edo/blob/main/docs/SELF-HOSTING.md) (Supabase project, `edo site setup`,
optionally Vercel).

## Commands

Every command accepts `--json` and `--help`. Exit codes: 0 ok, 1 failure, 2 usage error.

| Command | Does |
| --- | --- |
| `edo init` | Creates `.edo/` and installs the skills for the chosen agents (`--agents`, `--yes` for no prompts). Safe to re-run |
| `edo update` | Re-installs the skills from the version bundled with this CLI |
| `edo login` | Stores the site URL and API key in `~/.config/edo/config.json` (mode 0600). `EDO_SITE` and `EDO_API_KEY` override it |
| `edo new <slug>` | Scaffolds a lesson from the template |
| `edo validate [slug...]` | Schema, file references, secret scan, live YouTube check (`--offline` skips it) |
| `edo status` | Local lessons against pushed state and the site: changed, unpushed, open feedback |
| `edo push [slug...]` | Validates, then uploads every lesson whose content hash differs (`--message`, `--dry-run`, `--offline`) |
| `edo pull` | Writes open feedback into `.edo/feedback/` |
| `edo feedback resolve <id>...` | Marks feedback as handled on the site |
| `edo video check <url>...` | Checks that YouTube videos exist and prints title and channel |
| `edo site setup` | Site owner: applies the database migrations and exposes the `edo` schema (`--dry-run`) |
| `edo site user add <email>` | Site owner: creates the owner's login (password typed at a hidden prompt) |
| `edo site check` | Site owner: read-only diagnosis of the Supabase project and site configuration |

## What is in the package

`dist/edo.js` (the CLI with its dependencies bundled), `skills/` (the lesson-writing skills and the agent manifest) and
`migrations/` (the site's SQL migrations, read by `edo site setup`). The skills version always equals the CLI version.

## More

- Repository, issues and full documentation: <https://github.com/xouyi/edo>
- [Self-hosting guide](https://github.com/xouyi/edo/blob/main/docs/SELF-HOSTING.md)
- [Specification](https://github.com/xouyi/edo/blob/main/docs/SPEC.md)

## License

MIT. See [LICENSE](https://github.com/xouyi/edo/blob/main/LICENSE).
