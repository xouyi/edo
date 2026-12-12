# Releasing the CLI to npm

Only the owner of the `@xouyi` npm scope does this. Nothing here runs in CI; publishing is always a manual step.

## What gets published

`@xouyi/edo` (the `cli/` folder). `bun run build:cli` produces everything that ships:

- `cli/dist/edo.js`: the CLI bundled with `@edo/format`, `yaml` and `zod` (so the package has no runtime dependencies),
- `cli/skills/`: a copy of `skills/` (without its README),
- `cli/migrations/`: a copy of `supabase/migrations/*.sql`,
- `cli/LICENSE`: a copy of the root `LICENSE`.

All of these are git-ignored build output; `package.json` `files` puts them in the tarball. `prepack` runs the build, so
`npm publish` and `npm pack` always build first. The CLI needs Bun at runtime (`engines.bun`); the package says so in its README.

## One-time setup

1. An npm account that can publish under the `@xouyi` scope (`npm org ls xouyi`, or the scope is your user name). Turn on
   two-factor authentication for writes.
2. `npm login` (interactive, in your own terminal).
3. The first publish of a scoped package must be public; `publishConfig.access` already says `public`.
4. The license is MIT (`LICENSE` in the repository root, `"license": "MIT"` in both `package.json` files). The build copies
   `LICENSE` into `cli/` because npm only packs files inside `cli/`.

## Version rule

The CLI version, `cli/package.json` `version`, and the skills bundle version, `skills/manifest.json` `version`, are **the same
number**. `edo init` and `edo update` write the manifest version into `.edo/config.yaml` (`skills:`), so a project always records
which CLI release installed its skills. `bun run build:cli` and `bun test cli` fail when the two differ. Bump both together;
bump the version even when only skill text changed, because that is what makes `edo update` visible to users.

Use semver: patch for fixes and skill wording, minor for new commands or flags, major for breaking CLI or `.edo/` format changes.
While the version is `0.x`, minor bumps may break.

## Steps

1. **Check the tree.** On `main`, clean (`git status`), up to date with the remote.
2. **Run everything CI runs.** `bun install && (cd site && bun install) && bun run check`. It runs the tests, the typecheck, the
   build and the packed-binary smoke test (pack, install the tarball into an empty project, run the installed `edo`).
3. **Bump the version** in `cli/package.json` and `skills/manifest.json` (same value), and move the `[Unreleased]` entries in
   `CHANGELOG.md` under the new version with today's date.
4. **Look at what will ship.** `cd cli && npm pack --dry-run`. Expect exactly: `dist/edo.js`, `migrations/*.sql`, `skills/**`,
   `package.json`, `README.md`, `LICENSE`. Anything else (tests, `src/`, `.env`, `*.tgz`) is a mistake.
5. **Check the name** (first release only): `npm view @xouyi/edo` should answer 404 until you publish.
6. **Re-run the smoke test** on the final tree: `bun run build:cli && bun run smoke:cli`.
7. **Commit and tag.** `git commit -am "Release 0.1.0"`, `git tag v0.1.0`.
8. **Publish.** `cd cli && npm publish` (add `--otp=<code>` if asked; it builds through `prepack`). Do not publish from a dirty tree.
9. **Push** the commit and the tag: `git push && git push --tags`.
10. **Verify from the registry** in an empty folder:
    ```bash
    cd "$(mktemp -d)" && bunx @xouyi/edo@0.1.0 --version
    bunx @xouyi/edo@0.1.0 init --yes --agents claude && ls .claude/skills
    ```
11. **Update the docs.** Once published, the README quick start no longer needs the "not published yet" notice; remove it.

## If something goes wrong

- Published a broken version: `npm deprecate @xouyi/edo@<version> "<why>"`, fix, publish the next patch. `npm unpublish` is only
  possible for 72 hours and is discouraged.
- `403` on publish: not logged in, wrong account, or two-factor code missing.
- `bun scripts/build.ts` fails with a version mismatch: the manifest and package versions differ (see the version rule).
