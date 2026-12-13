# Releasing the CLI to npm

Pushing a git tag `v<version>` publishes `@xouyi/edo` to npm: the workflow `.github/workflows/release.yml` checks that the tag
equals the version files, runs everything CI runs, publishes, and creates the GitHub release. Only the owner of the `@xouyi`
npm scope can set this up (one secret, below). Publishing by hand still works and is described at the end.

## What gets published

`@xouyi/edo` (the `cli/` folder). `bun run build:cli` produces everything that ships:

- `cli/dist/edo.js`: the CLI bundled with `@edo/format`, `yaml` and `zod` (so the package has no runtime dependencies),
- `cli/skills/`: a copy of `skills/` (without its README),
- `cli/migrations/`: a copy of `supabase/migrations/*.sql`,
- `cli/LICENSE`: a copy of the root `LICENSE`.

All of these are git-ignored build output; `package.json` `files` puts them in the tarball. `prepack` runs the build, so
`npm publish` and `npm pack` always build first. The CLI needs Bun at runtime (`engines.bun`); the package says so in its README.

## One-time setup

1. An npm account that can publish under the `@xouyi` scope (the scope is your npm user name, or an organisation you own).
   Turn on two-factor authentication.
2. Create an access token on npmjs.com: Access Tokens > Generate New Token > **Granular Access Token**, permission
   **Read and write**, limited to the `@xouyi` scope (for the very first publish the package does not exist yet, so the token
   must cover the scope, not a single package), with an expiry date you will remember to renew.
3. Store it as a repository secret named `NPM_TOKEN`: GitHub > the repository > Settings > Secrets and variables > Actions >
   New repository secret. Or, from a terminal, `gh secret set NPM_TOKEN -R xouyi/edo` (it asks for the value; nothing is echoed).
4. Nothing else. `publishConfig.access` is `public`; the license is MIT (`LICENSE` in the repository root; the build copies it
   into `cli/` because npm only packs files inside `cli/`).

The repository itself may stay private: the npm package is public either way. But the package's `homepage` and the README's
"from source" instructions point at the GitHub repository, so other people can only follow them once the repository is public.
With a public repository you can also switch to npm "trusted publishing" (no token) and add `--provenance`; neither works
from a private one.

## Version rule

The CLI version, `cli/package.json` `version`, and the skills bundle version, `skills/manifest.json` `version`, are **the same
number**. `edo init` and `edo update` write the manifest version into `.edo/config.yaml` (`skills:`), so a project always records
which CLI release installed its skills. `bun run build:cli` and `bun test cli` fail when the two differ. Bump both together;
bump the version even when only skill text changed, because that is what makes `edo update` visible to users.

Use semver: patch for fixes and skill wording, minor for new commands or flags, major for breaking CLI or `.edo/` format changes.
While the version is `0.x`, minor bumps may break.

## Releasing

1. **Check the tree.** On `main`, clean (`git status`), up to date with the remote, CI green.
2. **Bump the version** (both files at once): `bun run bump 0.2.0`. Move the `[Unreleased]` entries in `CHANGELOG.md` under
   the new version with today's date.
3. **Commit, tag, push**:
   ```bash
   git commit -am "Release 0.2.0"
   git tag v0.2.0
   git push && git push --tags
   ```
4. **Watch the workflow**: GitHub > Actions > Release (about five minutes). It fails without publishing when the tag does not
   match the version files or any check fails. A failed run can be re-run after fixing the cause; if the fix needs a commit,
   delete the tag (`git tag -d v0.2.0 && git push origin :refs/tags/v0.2.0`), tag the new commit and push again.
5. **Verify from the registry** in an empty folder:
   ```bash
   cd "$(mktemp -d)" && bunx @xouyi/edo@0.2.0 --version
   bunx @xouyi/edo@0.2.0 init --yes --agents claude && ls .claude/skills
   ```
6. **After the first release**: remove the "not published yet" notices from `README.md`, `AGENTS.md` and `cli/README.md`.

People who installed the CLI get the new version with `bun add -g @xouyi/edo@latest` (or automatically with `bunx @xouyi/edo`),
then `edo update` in each project to refresh the skills.

## Publishing by hand

When the workflow cannot be used: `npm login`, then steps 1 and 2 above, `bun install && (cd site && bun install) && bun run check`,
`cd cli && npm pack --dry-run` (expect exactly `dist/edo.js`, `migrations/*.sql`, `skills/**`, `package.json`, `README.md`,
`LICENSE`), `npm publish` (add `--otp=<code>` if asked; it builds through `prepack`), then commit, tag and push. Pushing the tag
afterwards starts the workflow, whose publish step then fails because the version already exists; that failure is harmless.

## If something goes wrong

- Published a broken version: `npm deprecate @xouyi/edo@<version> "<why>"`, fix, publish the next patch. `npm unpublish` is only
  possible for 72 hours and is discouraged.
- `403` or `401` on publish: by hand, not logged in or a missing two-factor code; in the workflow, `NPM_TOKEN` is missing,
  expired, or does not cover the `@xouyi` scope.
- `You cannot publish over the previously published versions`: that version is already on npm. Bump and tag again.
- `bun scripts/build.ts` fails with a version mismatch: the manifest and package versions differ (see the version rule).
