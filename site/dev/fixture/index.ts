// Fixture mode: run the signed-in app with sample data and no Supabase.
//
// Active only when the dev server is started with EDO_FIXTURE=1. Every import of this directory sits behind
// `import.meta.dev`, which is a build-time constant: a production build contains none of this code
// (see dev/verify-prod-build.sh and tests/fixture-guard.test.ts).
/* eslint-disable @typescript-eslint/no-explicit-any */
import { fakeClaude } from './ai'
import { buildFixture, FIXTURE_USER, type FixtureStore } from './data'

export const FIXTURE_MARKER = '__EDO_FIXTURE_MARKER__'
export const FIXTURE_SECRET = 'fixture-secret-fixture-secret-0123456789'
export { FIXTURE_USER }

const g = globalThis as unknown as { __edoFixture?: FixtureStore }

/** One store per process, kept across hot reloads so progress made while testing survives an edit. */
export function fixtureStore(): FixtureStore {
  return (g.__edoFixture ??= buildFixture())
}

export function fixtureEnabled(): boolean {
  return process.env.EDO_FIXTURE === '1'
}

/** Stand-in for the Supabase client the server utils create. Same surface the routes use. */
export function fixtureClient(): any {
  const { db, files } = fixtureStore()
  return {
    from: (t: string) => db.from(t),
    schema: () => ({ from: (t: string) => db.from(t) }),
    rpc: async () => ({ data: null, error: { message: 'rpc is not available in fixture mode' } }),
    auth: { admin: { getUserById: async () => ({ data: { user: { email: FIXTURE_USER.email } }, error: null }) } },
    storage: {
      from: () => ({
        download: async (path: string) => {
          const blob = files.get(path)
          return blob ? { data: blob, error: null } : { data: null, error: { message: 'not found' } }
        },
        // Chat images (the user's own prefix only, like the storage policies).
        upload: async (path: string, body: Uint8Array, opts?: { contentType?: string }) => {
          files.set(path, new Blob([body as BlobPart], { type: opts?.contentType ?? 'application/octet-stream' }))
          return { data: { path }, error: null }
        },
        remove: async (paths: string[]) => {
          for (const p of paths) files.delete(p)
          return { data: [], error: null }
        },
      }),
    },
  }
}

export function fixtureSession() {
  const c = fixtureClient()
  return { user: { id: FIXTURE_USER.id, email: FIXTURE_USER.email, owner: true, db: c, storage: c.storage } }
}

export function fixtureClaude() {
  return { client: fakeClaude(), model: 'fixture-model' }
}

/** In-memory stand-in for the encrypted key table (see server/utils/aikey.ts). Kept across hot reloads like the data. */
const gk = globalThis as unknown as { __edoFixtureKeys?: Map<string, { ciphertext: string; last4: string; added_at: string }> }
export const fixtureKeyStore = {
  async get(userId: string) { return (gk.__edoFixtureKeys ??= new Map()).get(userId) ?? null },
  async put(userId: string, row: { ciphertext: string; last4: string; added_at: string }) { (gk.__edoFixtureKeys ??= new Map()).set(userId, row) },
  async remove(userId: string) { (gk.__edoFixtureKeys ??= new Map()).delete(userId) },
}

/** Called by the session seam on every request; makes the Claude stand-in and the secret reachable from the sync helpers in server/utils/claude.ts. */
export function installFixture() {
  const api = { session: fixtureSession, claude: fixtureClaude, secret: FIXTURE_SECRET, keyStore: fixtureKeyStore }
  ;(globalThis as unknown as { __edoFixtureApi?: typeof api }).__edoFixtureApi = api
  return api
}
