import { describe, expect, test } from 'bun:test'
import { listFiles, removeUserFiles, type StorageApi, type StorageEntry } from '../server/utils/accountdelete'

// A fake bucket: paths -> files. list() honours limit/offset and reports folders without an id, like Supabase.
function fakeStorage(paths: string[], opts: { failRemoveAt?: number; failList?: string } = {}) {
  const files = new Set(paths)
  const removed: string[][] = []
  const calls: { path: string; limit: number; offset: number }[] = []
  const api: StorageApi = {
    async list(path, o) {
      calls.push({ path, ...o })
      if (opts.failList === path) return { data: null, error: { message: 'boom' } }
      const kids = new Map<string, StorageEntry>()
      for (const f of files) if (f.startsWith(path + '/')) {
        const [head, ...rest] = f.slice(path.length + 1).split('/')
        kids.set(head!, rest.length ? { name: head! } : { name: head!, id: 'id-' + head })
      }
      return { data: [...kids.values()].sort((a, b) => a.name.localeCompare(b.name)).slice(o.offset, o.offset + o.limit), error: null }
    },
    async remove(ps) {
      if (opts.failRemoveAt === removed.length) return { error: { message: 'nope' } }
      removed.push(ps)
      ps.forEach((p) => files.delete(p))
      return { error: null }
    },
  }
  return { api, files, removed, calls }
}

describe('removeUserFiles', () => {
  test('walks nested folders and removes only the user prefix', async () => {
    const s = fakeStorage(['u1/p/l/a.md', 'u1/p/l/b.png', 'u1/chat/L/x.png', 'u1/top.txt', 'u2/p/l/keep.md', 'u10/p/keep.md'])
    expect(await removeUserFiles(s.api, 'u1')).toBe(4)
    expect([...s.files].sort()).toEqual(['u10/p/keep.md', 'u2/p/l/keep.md'])
  })
  test('pages through more than 1000 entries', async () => {
    const s = fakeStorage(Array.from({ length: 2500 }, (_, i) => `u1/p/l/f${String(i).padStart(4, '0')}`))
    expect((await listFiles(s.api, 'u1/p/l')).length).toBe(2500)
    expect(s.calls.filter((c) => c.path === 'u1/p/l').map((c) => c.offset)).toEqual([0, 1000, 2000])
  })
  test('removes in batches of at most 100', async () => {
    const s = fakeStorage(Array.from({ length: 250 }, (_, i) => `u1/f${i}`))
    await removeUserFiles(s.api, 'u1')
    expect(s.removed.map((b) => b.length)).toEqual([100, 100, 50])
  })
  test('an empty prefix is fine and removes nothing', async () => {
    const s = fakeStorage([])
    expect(await removeUserFiles(s.api, 'u1')).toBe(0)
    expect(s.removed).toEqual([])
  })
  test('a failing list or remove throws, and nothing after it is attempted', async () => {
    const l = fakeStorage(['u1/p/a'], { failList: 'u1/p' })
    await expect(removeUserFiles(l.api, 'u1')).rejects.toThrow('storage list failed')
    expect(l.removed).toEqual([])
    const r = fakeStorage(Array.from({ length: 250 }, (_, i) => `u1/f${i}`), { failRemoveAt: 1 })
    await expect(removeUserFiles(r.api, 'u1')).rejects.toThrow('storage remove failed')
    expect(r.removed.length).toBe(1)
  })
})
