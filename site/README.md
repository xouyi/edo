# edo site

Nuxt 4 + ElfUI (`@xouyi/elfui`) + Supabase. A private reading site: lessons arrive from the `edo` CLI over an
HTTP API (`/api/v1`), you read them on phone, tablet or desktop. Single owner, closed system. UI language: Turkish.

The site is **not** part of the root Bun workspace; it has its own lockfile and uses the format package as
`"@edo/format": "file:../packages/format"`.

## Set up a Supabase project

1. Create a project at supabase.com.
2. **Run the migration**: open `supabase/migrations/20261206000000_init.sql` in the SQL editor and run it
   (or `supabase db push` if you use the Supabase CLI). It creates the tables, row-level security, the
   `edo_push_version` function and the private `edo-assets` Storage bucket with its read policy.
   If the bucket was not created (older projects), create a **private** bucket named `edo-assets` in Storage;
   the policy only needs `storage.objects` read access for the owner's own `<user id>/` prefix.
3. **Disable public sign-ups**: Authentication -> Sign In / Providers -> turn off "Allow new users to sign up"
   (and leave every social provider off). There is no sign-up page in the site.
4. **Create the owner user**: Authentication -> Users -> Add user, e-mail + password (tick "Auto confirm").
5. Copy the project URL, the anon (publishable) key and the service-role key from Project settings -> API.

## Configure

```sh
cp .env.example .env   # then fill it in
```

| Variable | Where it is used |
| --- | --- |
| `SUPABASE_URL`, `SUPABASE_KEY` | public (browser and server); the anon key is protected by row-level security |
| `SUPABASE_SERVICE_KEY` | **server only**, read from the process environment at runtime by `server/utils/supabase.ts`; never put it in `runtimeConfig.public` |
| `EDO_ALLOWED_EMAILS` | comma-separated allow-list; every server route rejects other sessions, and an empty list lets nobody in |
| `ANTHROPIC_API_KEY`, `EDO_CLAUDE_MODEL` | reserved for the quiz grader / tutor (server routes only) |

## Run

```sh
bun install
bun run dev          # http://localhost:3000
bun test             # PGlite migration tests + server utility tests
bun run typecheck
bun run build        # then: node .output/server/index.mjs
```

Sign in at `/login`, open Settings, create an API key, then on your machine:

```sh
edo login            # site URL + the key
edo push
```

## Notes

- Every route except `/login` needs a session; `server/middleware/auth.ts` enforces this (and the allow-list) before any
  handler runs, and authenticates `/api/v1/*` by API key. Keys are stored as sha256 only.
- `bun test` verifies the migration against PGlite with a small stub of Supabase's `auth`/`storage` schemas and roles. It is
  not a substitute for running the migration on a real project once.
- Lesson HTML pages are fetched with the session and shown in `<iframe sandbox="allow-scripts" srcdoc>` (no `allow-same-origin`).
- Extension points for the next features are marked `SLOT` in `app/pages/index.vue` (review queue) and
  `app/pages/projects/[project]/[lesson].vue` (Quiz and Sor tabs).
