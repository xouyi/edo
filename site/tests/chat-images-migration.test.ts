import { expect, test } from 'bun:test'
import { freshDb } from './helpers/supabase-stub'

const A = '11111111-1111-1111-1111-111111111111'

test('after the last migration a signed-in account can read its own files but cannot write or delete them directly', async () => {
  const db = await freshDb(Infinity)
  await db.exec(`insert into auth.users (id, email) values ('${A}', 'a@x.test')`)
  await db.exec(`insert into storage.objects (bucket_id, name) values ('edo-assets', '${A}/chat/l/server.jpg')`) // the server (service role)
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${A}', false)`)
  try {
    let err: unknown
    try { await db.exec(`insert into storage.objects (bucket_id, name) values ('edo-assets', '${A}/chat/l/direct.jpg')`) } catch (e) { err = e }
    expect(err).toBeTruthy()
    await db.exec(`delete from storage.objects where name = '${A}/chat/l/server.jpg'`).catch(() => {})
    expect((await db.query<{ name: string }>(`select name from storage.objects`)).rows).toEqual([{ name: `${A}/chat/l/server.jpg` }])
  } finally {
    await db.exec(`reset role`)
    await db.close()
  }
})
