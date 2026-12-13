# Self-hosting the edo site

edo has no hosted service. You run the site yourself: a Nuxt app in [`site/`](../site/) that stores everything in your own
Supabase project, optionally deployed on Vercel. This is the whole path, from nothing to "I pushed a lesson and read it on my
phone". Allow 20 to 30 minutes.

Steps marked **(you)** need a human: creating accounts, choosing passwords, handling secrets. An AI agent can run the other
commands once you have given it the values. Never paste secrets into a chat with an agent that logs it; put them in `site/.env`
yourself.

## What you need

- [Bun](https://bun.sh) 1.3+ and Git.
- A [Supabase](https://supabase.com) account (the free plan works).
- Optional: a [Vercel](https://vercel.com) account, to reach the site from your phone without running it on your computer.
- Optional: an Anthropic API key, for the tutor, open-answer grading and practice questions. Without it the site works and shows a
  notice where the AI features would be.
- The edo CLI: `bun add -g @xouyi/edo`. The site itself is not on npm, so you need a clone of the repository anyway; from it
  the CLI also runs without installing, and `edo` below can mean `bun /path/to/edo/cli/src/index.ts`:
  ```bash
  git clone https://github.com/xouyi/edo.git && cd edo && bun install
  alias edo="bun $PWD/cli/src/index.ts"
  ```

The commands below run from the repository root (they read `site/.env` with `--env-file`).

## Checklist

### 1. Create the Supabase project (you)

1. Dashboard, **New project**. Pick a name, a region near you, and a strong **database password**. Save the password in a
   password manager: you need it in step 3 and the dashboard will not show it again.
2. Wait until the project says it is ready. Right after creation the project URL can answer **HTTP 526** (certificate not issued
   yet) for a few minutes; wait, then continue.

### 2. Collect the values (you)

| Value | Where | Looks like |
| --- | --- | --- |
| Project URL | Project Settings > Data API (it is also in the **Connect** dialog) | `https://abcdefghijkl.supabase.co` |
| Publishable key | Project Settings > API Keys > "Publishable key" | `sb_publishable_...` |
| Secret key | Project Settings > API Keys > "Secret keys" > reveal / create one | `sb_secret_...` |
| Database connection string | Click **Connect** at the top of the dashboard > "Connection string" > **Session pooler** (or "Direct connection" if your network has IPv6). Use **port 5432**. Not the "Transaction pooler" (port 6543) | `postgres://postgres.abcdefghijkl:[YOUR-PASSWORD]@aws-0-eu-west-1.pooler.supabase.com:5432/postgres` |

Legacy projects still show the JWT keys (`anon`, `service_role`); they work in the same variables.

Replace `[YOUR-PASSWORD]` with the database password from step 1. If the password contains characters such as `@ : / ? # %`,
percent-encode them in the URL (`@` becomes `%40`); the easiest fix is to reset the password in Project Settings > Database to
letters and digits only.

### 3. Fill `site/.env` (you)

```bash
cp site/.env.example site/.env      # never commit .env; it is git-ignored
$EDITOR site/.env
```

Add the connection string to the same file; `edo site setup` reads it from there and `site/` ignores the extra line:

```
EDO_DATABASE_URL=postgres://postgres.abcdefghijkl:YOUR_PASSWORD@aws-0-eu-west-1.pooler.supabase.com:5432/postgres
```

Every variable:

| Variable | Required | What it does | Example |
| --- | --- | --- | --- |
| `SUPABASE_URL` | yes | Project URL. Read at build time into the public config: redeploy after changing it | `https://abcdefghijkl.supabase.co` |
| `SUPABASE_KEY` | yes | Publishable key. Safe for the browser; row-level security protects the data | `sb_publishable_...` |
| `SUPABASE_SERVICE_KEY` | yes | Secret key. **Server only**, bypasses row-level security; used by the CLI API and storage uploads. Never expose it | `sb_secret_...` |
| `EDO_ALLOWED_EMAILS` | yes | Comma-separated e-mail addresses allowed to use the site. Empty means nobody can sign in | `you@example.com` |
| `EDO_SIGNUP` | optional | `closed` (default) or `open`. Open means anyone can create an account; see [Accounts](#accounts). Read at runtime | `closed` |
| `EDO_SECRET` | for practice questions and personal Claude keys | At least 32 random characters; seals practice-question tokens and encrypts users' own Claude keys. Keep it stable | `openssl rand -base64 32` |
| `ANTHROPIC_API_KEY` | optional | Turns on the tutor, AI grading, practice questions. Server only. Empty: the AI features show a notice | `sk-ant-...` |
| `EDO_CLAUDE_MODEL` | optional | Claude model id | `claude-sonnet-5-5` (default) |
| `EDO_TUTOR_WEB_SEARCH` | optional | The tutor's web search and video finding are on whenever a Claude key is set (billed per search). `0` turns them off | `0` |
| `RESEND_API_KEY`, `EDO_MAIL_FROM`, `EDO_MAIL_HOOK_SECRET` | for account e-mails | Confirmation and password-reset e-mails through [Resend](https://resend.com). Only needed when other people sign up, or to use "Forgot password?" | see [Accounts](#accounts) |
| `EDO_OPERATOR_NAME`, `EDO_CONTACT_EMAIL` | for an open site | Who runs the site and a contact address, shown on `/terms` and `/privacy` | `Jane Doe`, `hello@example.com` |
| `EDO_TURNSTILE_SITE_KEY` | for an open site | Public Cloudflare Turnstile site key: bot check on the auth forms. Set it before enabling CAPTCHA in Supabase | see [Accounts](#accounts) |
| `EDO_QUOTA_STORAGE_MB` | optional | Stored data per non-owner account, in MB | `500` (default) |
| `EDO_TRUST_PROXY` | only behind your own reverse proxy | `1` makes the rate limits use the visitor's address from `X-Forwarded-For`. Leave unset on Vercel and when there is no proxy | `1` |
| `EDO_SITE_URL` | optional | Public address of the site, used for the links in account e-mails. Unset: the address Supabase called the hook on | `https://edo.example.com` |
| `EDO_DATABASE_URL` | for `edo site setup` / `check` only | Postgres connection string. Used by the CLI, **not** by the site; do not set it on Vercel | see step 2 |

`site/.env.example` lists the same variables. `EDO_SIGNUP` and the e-mail variables matter only if you open the site to other people; leave them unset otherwise.

Check the file before going on: `edo site check --env-file site/.env` (it will report what is still missing; the database parts
pass after step 4).

### 4. Create the schema

```bash
edo site setup --env-file site/.env --dry-run   # shows which migrations would run, changes nothing
edo site setup --env-file site/.env
```

This applies `supabase/migrations/*.sql` in order, one transaction per file (the `edo` schema with all tables and row-level
security, the private `edo-assets` storage bucket), grants the schema to the service role, and adds `edo` to the Data API's exposed
schemas so no dashboard click is needed. Running it again is safe: it applies only new files. If it cannot expose the schema
(not a Supabase database, or no permission) it prints the dashboard steps instead:
Project Settings > API (or Integrations > Data API > Settings) > **Exposed schemas** > add `edo` > save.

### 5. Close public sign-ups (you)

Dashboard > Authentication > Sign In / Providers > turn **off** "Allow new users to sign up" and leave social providers off.
The site's default is a closed system (`EDO_ALLOWED_EMAILS` plus no sign-up page), but Supabase's own sign-up endpoint is public
unless you close it. `edo site check` fails while it is on. **Skip this step only if you are opening sign-ups** (see [Accounts](#accounts)): with `EDO_SIGNUP=open` in the env file the check expects the switch to be on instead.

### 6. Create your login (you)

```bash
edo site user add you@example.com --env-file site/.env
```

It asks for a password twice at a hidden prompt (at least 12 characters), so it cannot run without a terminal. The e-mail must also
be in `EDO_ALLOWED_EMAILS` (in open mode that list names the owners).

### 7. Verify

```bash
edo site check --env-file site/.env
```

Read-only. It checks that the project answers, the `edo` schema is reachable with the service key, `anon` sees nothing, the bucket
exists and is private, sign-ups match `EDO_SIGNUP` (off on a closed site, on for an open one), the Resend variables are set when the site is open, the allow-list is set and no migration is pending (only when `EDO_DATABASE_URL` is set). Exit code 1 means a required check failed;
each line says how to fix it.

### 8. Run it locally

```bash
cd site && bun install && bun run dev      # http://localhost:3000
```

Sign in, open **Settings**, and create an API key (shown once).

### 9. Deploy to Vercel (optional)

1. Vercel > Add New > Project > import your GitHub copy of the repository.
2. **Root Directory: `site`**. Keep "Include source files outside of the Root Directory in the Build Step" on (the default): the
   site installs `@edo/format` from `../packages/format`. Framework and Bun are detected; `site/vercel.json` sets the region the server functions run in (`"regions": ["dub1"]`, Dublin). **Change it to the Vercel region nearest
   your Supabase project** (for example `fra1` Frankfurt, `iad1` US East, `sin1` Singapore) and commit: every page waits on the database, so a far-away
   region makes the whole site slow. It also pins
   `bun install --frozen-lockfile`.
3. Environment Variables (Production, and Preview if you use it): every row of the table in step 3 except `EDO_DATABASE_URL`.
   Set them **before** the first deploy. `SUPABASE_URL` and `SUPABASE_KEY` are baked in at build time: redeploy after changing them.
4. Deploy. Only for an open site: finish the Supabase side described under [Accounts](#accounts) (it needs the deployed address).
5. Run `edo site check --env-file site/.env` again (it checks Supabase, not Vercel), then open the deployed URL and sign in.

**Limit: pushes are capped at about 4.5 MB per request on Vercel.** Larger bodies are rejected by the platform with HTTP 413 before
the site sees them. Keep lesson media small (a lesson's files should total under about 4 MB), or host the site yourself
(`bun run build` then `node .output/server/index.mjs`, which has no such limit; the format allows 20 MB per file).

### 10. Connect the CLI

On the machine where you write lessons:

```bash
edo login --site https://your-site.vercel.app --key edo_...    # key from Settings > API keys
edo status
```

`edo login` checks the key and stores it in `~/.config/edo/config.json` (mode 0600). In CI or scripts use `EDO_SITE` and
`EDO_API_KEY` instead. Then, in a project: `edo init`, ask your agent for a lesson, `edo push`.

## Accounts

> The exact steps for opening sign-ups (Supabase settings, Resend, the hook, Site URL, Terms and Privacy) are in [`site/README.md`](../site/README.md), "Accounts and sign-up" and "E-mail with Resend". Everything else in this guide is for the default closed site.

- **Closed (`EDO_SIGNUP=closed`, the default).** Only e-mail addresses in `EDO_ALLOWED_EMAILS` can use the
  site, and there is no sign-up page. You create each login with `edo site user add`. Claude features use the server's `ANTHROPIC_API_KEY`.
- **Open (`EDO_SIGNUP=open`).** Anyone can create an account at `/signup`; e-mail confirmation is required. This needs a real
  e-mail sender, because Supabase's built-in mailer is for testing only and heavily rate limited. edo sends account e-mails through
  Resend: verify your domain there, set `RESEND_API_KEY`, `EDO_MAIL_FROM` and `EDO_MAIL_HOOK_SECRET`, and enable Supabase's Send Email
  hook (Authentication > Hooks) with the URL `https://<your site>/api/public/auth/email-hook`. Also set Authentication > URL
  Configuration > Site URL to your deployed address. Turn
  "Allow new users to sign up" **on** in Supabase for this mode (step 5 applies to the closed mode). A password-reset flow exists.
  `/terms` and `/privacy` have a plain baseline text; set `EDO_OPERATOR_NAME` and `EDO_CONTACT_EMAIL` so they name you, and read them before inviting anyone.
- **Bot check, quotas, deleting accounts.** An open site should have the Cloudflare Turnstile check (`EDO_TURNSTILE_SITE_KEY`, then
  CAPTCHA protection in Supabase, in that order). Accounts that are not owners have limits (20 projects, 300 lessons, 500 MB, ...), shown
  in Settings > Usage. Users delete their own account in Settings. Details for all three: [`site/README.md`](../site/README.md).
- **Who pays for Claude.** `ANTHROPIC_API_KEY` on the server is used only for the owner e-mails in `EDO_ALLOWED_EMAILS`. Every other
  user adds their own Claude API key in Settings; it is stored encrypted with `EDO_SECRET`, so keep that stable and secret.

## Updating later

```bash
git pull
bun install && (cd site && bun install)
edo site setup --env-file site/.env     # applies only the migrations you do not have yet
edo site check --env-file site/.env
```

Then redeploy (Vercel redeploys on push). With the npm package, `bun add -g @xouyi/edo@latest` brings the newest migrations along:
the CLI ships a copy of them. **Never edit a migration that was applied**; new changes are new files.

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| `password authentication failed` from `edo site setup` | Wrong database password, or special characters not percent-encoded in `EDO_DATABASE_URL`. Reset it (Project Settings > Database), prefer letters and digits, paste the string again. With the pooler the user is `postgres.<project-ref>`, not `postgres` |
| Cannot connect, or hangs on port 6543 | You used the transaction pooler. Use the session pooler or direct connection, port **5432** |
| Cannot connect to the direct host | The direct host is IPv6-only on some plans; use the session pooler string |
| HTTP **526** on the project URL right after creating it | The certificate is not ready. Wait a few minutes and retry |
| `PGRST106` / "The schema must be one of the following" | The `edo` schema is not exposed. `edo site setup` sets it (role setting `pgrst.db_schemas`) and reloads PostgREST. Manual alternative: dashboard > Project Settings > API (or Integrations > Data API > Settings) > Exposed schemas > add `edo`. If you set it by SQL once, that role setting wins over the dashboard field; hand control back with `alter role authenticator reset pgrst.db_schemas;` |
| `PGRST205`, "table edo.projects not found" | Schema is exposed but migrations are missing: run `edo site setup` |
| `42501` permission denied | The service role lacks grants: run `edo site setup`, and check `SUPABASE_SERVICE_KEY` really is the secret key, not the publishable one |
| Sign-in refused although the password is right (closed mode) | The e-mail is not in `EDO_ALLOWED_EMAILS` (on the host too: Vercel > Settings > Environment Variables, then redeploy). The check is case-insensitive and exact |
| The Ask (tutor) tab errors after an update | A migration is pending (the tutor needs `20261212000000_tutor_agent.sql`). Run `edo site setup`, then reload; `edo site check` lists pending migrations when `EDO_DATABASE_URL` is set |
| `edo push` fails with HTTP 413 or a non-JSON error on Vercel | The request is over about 4.5 MB because of large images or clips. Shrink the media, or self-host the site without that limit |
| `edo push` says 401 | The API key was revoked or mistyped. Create a new one in Settings and run `edo login` again |
| `edo site user add` says it needs a terminal | It reads the password with a hidden prompt; run it in an interactive shell |
| Practice questions return 503, or saving a personal Claude key is refused | `EDO_SECRET` is missing or shorter than 32 characters |
| The tutor, grading and practice questions show a notice | No Claude key: `ANTHROPIC_API_KEY` is not set on the server, or (open mode, non-owner account) the user has not added their own key in Settings. This is the intended behaviour without a key |
| `edo` says it needs Bun | Install Bun (https://bun.sh); the CLI does not run on Node.js |

Still stuck? Run `edo site check --env-file site/.env --json` and open an issue with the output (it never prints secrets).
