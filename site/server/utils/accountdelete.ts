// Account deletion helpers. Pure: Storage is passed in, so tests need no network.
export interface StorageEntry { name: string; id?: string | null }
export interface StorageApi {
  list(path: string, opts: { limit: number; offset: number }): Promise<{ data: StorageEntry[] | null; error: { message: string } | null }>
  remove(paths: string[]): Promise<{ error: { message: string } | null }>
}

const PAGE = 1000
const BATCH = 100

/** Every file under `prefix` (no trailing slash), folders walked recursively. list() returns folders as entries without an id. */
export async function listFiles(storage: StorageApi, prefix: string): Promise<string[]> {
  const files: string[] = []
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await storage.list(prefix, { limit: PAGE, offset })
    if (error) throw new Error(`storage list failed: ${error.message}`)
    for (const e of data ?? []) {
      if (e.id) files.push(`${prefix}/${e.name}`)
      else files.push(...(await listFiles(storage, `${prefix}/${e.name}`)))
    }
    if (!data || data.length < PAGE) return files
  }
}

/** Deletes everything under `<userId>/`. Throws on the first failure (nothing after it is attempted); returns how many files went. */
export async function removeUserFiles(storage: StorageApi, userId: string): Promise<number> {
  const files = await listFiles(storage, userId)
  for (let i = 0; i < files.length; i += BATCH) {
    const { error } = await storage.remove(files.slice(i, i + BATCH))
    if (error) throw new Error(`storage remove failed: ${error.message}`)
  }
  return files.length
}
