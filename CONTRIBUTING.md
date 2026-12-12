# Contributing

Thanks for helping. edo is small; most changes touch one part. [`AGENTS.md`](AGENTS.md) (part 2) has the same facts in
the form a coding agent needs; this page is for people.

## Setup

You need [Bun](https://bun.sh) 1.3+ (developed on 1.4) and Git.

```bash
git clone https://github.com/xouyi/edo.git && cd edo
bun install                 # workspace: packages/format and cli
(cd site && bun install)    # the Nuxt site is a separate project with its own lockfile
```

Run the CLI from source: `bun cli/src/index.ts --help`.

## Checks

| Part | Tests | Typecheck |
| --- | --- | --- |
| `packages/format`, `cli` | `bun test packages cli` | `bunx tsc -p cli/tsconfig.json` (or `bun run typecheck` for all workspaces) |
| `site` | `cd site && bun test` | `cd site && bun run typecheck` |
| CLI package | `bun run build:cli && bun run smoke:cli` (packs, installs the tarball into an empty project, runs it) | |

`bun run check` runs all of it, in the order CI does. Run it before you open a pull request.

Tests never touch the network or a real database: the CLI tests start a fake site and serve PGlite over a socket; the site
tests apply the migrations to PGlite. Use `EDO_FIXTURE=1` (see `site/README.md`) to work on the site without Supabase.

## Style

- TypeScript, ES modules, strict mode. No semicolons, single quotes, two-space indent (`.editorconfig`). Imports of local files
  keep the `.ts` extension.
- Small files, plain functions, no framework in the CLI. Arguments go through `cli/src/lib/args.ts`; every command accepts
  `--json`, prints human text otherwise, and returns the exit code (0, 1 failure, 2 usage).
- Errors the user should read are `CliError` / `UsageError`. Never print a secret: use `scrub` from `lib/siteenv.ts`.
- Comments explain why, not what. Docs and messages are plain English; no emojis.
- A test for each behaviour you add. CLI tests spawn the real CLI (`cli/test/helpers.ts`).

## Adding a database migration

1. Create `supabase/migrations/<YYYYMMDDHHMMSS>_<what>.sql` with a timestamp later than every existing file. Files run in name order,
   once each, in one transaction per file (so no `begin`/`commit`), tracked in `edo.schema_migrations`.
2. **Never edit a migration that has been applied anywhere** (including one that is merged). Add a new file instead.
3. Everything lives in the `edo` schema, with row-level security on; grant nothing to `anon`.
4. Add a migration test in `site/tests/` (see `tutor-migration.test.ts`) and run `bun test cli` (it applies the real migrations
   against PGlite).
5. `bun run build:cli` copies the files into the CLI package; users get them with the next CLI release and apply them by running
   `edo site setup` again.

## Adding an agent to `skills/manifest.json`

1. Read the agent's official documentation for project-level skills and instructions (see `skills/README.md` for what was checked).
2. Add `"<agent>": { "skillsDir": "<dir or null>", "instructionsFile": "<file>" }` under `agents` in `skills/manifest.json`.
   `skillsDir: null` makes the CLI copy skills to `.edo/skills/`.
3. Add the name to `AGENTS` in `packages/format/src/schema.ts` (this is what `edo init --agents` accepts).
4. Add a row with the documentation URL and the date to `skills/README.md` and to the table in the root `README.md`.
5. Add or extend a test in `cli/test/init.test.ts`, then run `bun run check`.

## Releases

Maintainers follow [`docs/RELEASING.md`](docs/RELEASING.md). Add a line under `[Unreleased]` in `CHANGELOG.md` for user-visible changes.
