# Releasing the CLI to npm

Pushing a git tag `v<version>` publishes `@xouyi/edo` to npm: the workflow `.github/workflows/release.yml` checks that the tag
equals the version files, runs everything CI runs, publishes, and creates the GitHub release. Only the owner of the `@xouyi`
npm scope can set this up (once, below); no token is stored anywhere. Publishing by hand still works and is described at the end.

## What gets published

`@xouyi/edo` (the `cli/` folder). `bun run build:cli` produces everything that ships:

- `cli/dist/edo.js`: the CLI bundled with `@edo/format`, `yaml` and `zod` (so the package has no runtime dependencies),
- `cli/skills/`: a copy of `skills/` (without its README),
- `cli/migrations/`: a copy of `supabase/migrations/*.sql`,
- `cli/LICENSE`: a copy of the root `LICENSE`.

All of these are git-ignored build output; `package.json` `files` puts them in the tarball. `prepack` runs the build, so
`npm publish` and `npm pack` always build first. The CLI needs Bun at runtime (`engines.bun`); the package says so in its README.

## One-time setup

The workflow publishes through npm **trusted publishing**: npm accepts a publish that comes from this repository's
`release.yml`, proven by a short-lived OIDC token from GitHub. There is no npm token to create, store or renew.

A trusted publisher is a setting of an existing package, so the **first** version is published by hand:

1. An npm account that can publish under the `@xouyi` scope (the scope is your npm user name, or an organisation you own).
   Turn on two-factor authentication.
2. First publish, from your own terminal: `npm login`, then `bun install && (cd site && bun install) && bun run check`, then
   `cd cli && npm publish` (`publishConfig.access` is already `public`; add `--otp=<code>` if asked). Then tag that commit
   (`git tag v0.1.0 && git push --tags`); the workflow run for that one tag fails at the publish step because the version
   already exists, which is harmless.
3. On npmjs.com: Packages > `@xouyi/edo` > Settings > **Trusted publishing** > GitHub Actions, with exactly (all case-sensitive):
   organization or user `xouyi`, repository `edo`, workflow filename `release.yml`, no environment. npm does not check the values
   when you save them, and a new configuration must publish successfully within two days or it expires: release a patch
   version soon after (see "Releasing").
4. After the first release through the workflow works: Settings > Publishing access > "Require two-factor authentication and
   disallow tokens", so nothing but the workflow (and you, with 2FA) can publish.

Things that must stay true: the workflow file keeps the name `release.yml`; `repository.url` in `cli/package.json` matches the
GitHub repository exactly; the job runs on a GitHub-hosted runner with `id-token: write` and npm 11.5.1 or later (the workflow
installs the current npm).

Private repository: npm's documentation says provenance is not generated for private repositories "even though you're using
trusted publishing", which implies publishing itself works from one, but it does not say so outright and this has not been
tried here. If the publish step answers 401/404 with everything above correct, make the repository public (the README's
"from source" instructions and the package's `homepage` need that anyway) or fall back to a token: add
`env: NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}` to the publish step.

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
This is not possible once "disallow tokens" is on and you are not at a terminal with your second factor.

## If something goes wrong

- Published a broken version: `npm deprecate @xouyi/edo@<version> "<why>"`, fix, publish the next patch. `npm unpublish` is only
  possible for 72 hours and is discouraged.
- `403`, `401` or `404` on publish: by hand, not logged in or a missing two-factor code; in the workflow, the trusted publisher
  on npmjs.com does not match (user `xouyi`, repository `edo`, file `release.yml`), it expired unused, or the repository is
  private (see above).
- `You cannot publish over the previously published versions`: that version is already on npm. Bump and tag again.
- `bun scripts/build.ts` fails with a version mismatch: the manifest and package versions differ (see the version rule).
