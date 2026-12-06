// A small in-memory stand-in for the part of the Supabase query builder the server routes use.
// Pure TypeScript: no Nuxt auto-imports, so `bun test` can exercise it directly.
/* eslint-disable @typescript-eslint/no-explicit-any */
export type Row = Record<string, any>
export interface DbError { message: string; code?: string }
export interface Result { data: any; error: DbError | null; count?: number | null }

type Pred = (r: Row) => boolean
type Order = { col: string; asc: boolean; nullsFirst: boolean }
export interface Relation { fk: string; table: string }

export interface DbOptions {
  /** Columns that identify a row for upserts without onConflict, and defaults for new rows. */
  defaults?: Record<string, (r: Row) => Row>
  /** FK relations usable in select strings: relations[table][name]. */
  relations?: Record<string, Record<string, Relation>>
  /** Called after every write (insert, update, upsert) so tests and fixtures can emulate triggers. */
  afterWrite?: (db: MemoryDb, table: string, rows: Row[]) => void
}

let lastTick = 0
/** Strictly increasing ISO timestamps: rows created in the same millisecond still sort in insertion order. */
export function tick(): string {
  lastTick = Math.max(Date.now(), lastTick + 1)
  return new Date(lastTick).toISOString()
}

export class MemoryDb {
  tables = new Map<string, Row[]>()
  constructor(seed: Record<string, Row[]>, public opts: DbOptions = {}) {
    for (const [k, v] of Object.entries(seed)) this.tables.set(k, v)
  }
  rows(table: string): Row[] {
    let t = this.tables.get(table)
    if (!t) this.tables.set(table, (t = []))
    return t
  }
  from(table: string) {
    return new Query(this, table)
  }
  /** The real client switches schema; here there is only one. */
  schema() {
    return this
  }
}

function compare(a: any, b: any): number {
  if (a === b) return 0
  return a < b ? -1 : 1
}

function splitTop(s: string): string[] {
  const out: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of s) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (ch === ',' && depth === 0) {
      out.push(cur.trim())
      cur = ''
    } else cur += ch
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

export class Query implements PromiseLike<Result> {
  private op: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select'
  private preds: Pred[] = []
  private orders: Order[] = []
  private cols = '*'
  private sel: { count?: boolean; head?: boolean } = {}
  private max?: number
  private from_ = 0
  private mode: 'many' | 'single' | 'maybe' = 'many'
  private payload: Row[] = []
  private patch: Row = {}
  private conflict: string[] = []
  private returning = false

  constructor(private db: MemoryDb, private table: string) {}

  select(cols = '*', opts: { count?: 'exact'; head?: boolean } = {}) {
    if (this.op === 'select') {
      this.cols = cols
      this.sel = { count: !!opts.count, head: !!opts.head }
    } else {
      this.cols = cols
      this.returning = true
    }
    return this
  }
  insert(rows: Row | Row[]) {
    this.op = 'insert'
    this.payload = Array.isArray(rows) ? rows : [rows]
    return this
  }
  upsert(rows: Row | Row[], opts: { onConflict?: string } = {}) {
    this.op = 'upsert'
    this.payload = Array.isArray(rows) ? rows : [rows]
    this.conflict = (opts.onConflict ?? 'id').split(',').map((s) => s.trim())
    return this
  }
  update(patch: Row) {
    this.op = 'update'
    this.patch = patch
    return this
  }
  delete() {
    this.op = 'delete'
    return this
  }

  eq(c: string, v: any) { this.preds.push((r) => r[c] === v); return this }
  neq(c: string, v: any) { this.preds.push((r) => r[c] !== v); return this }
  is(c: string, v: any) { this.preds.push((r) => (v === null ? r[c] == null : r[c] === v)); return this }
  gt(c: string, v: any) { this.preds.push((r) => r[c] != null && r[c] > v); return this }
  gte(c: string, v: any) { this.preds.push((r) => r[c] != null && r[c] >= v); return this }
  lt(c: string, v: any) { this.preds.push((r) => r[c] != null && r[c] < v); return this }
  lte(c: string, v: any) { this.preds.push((r) => r[c] != null && r[c] <= v); return this }
  in(c: string, vs: any[]) { this.preds.push((r) => vs.includes(r[c])); return this }
  not(c: string, op: string, v: any) {
    if (op === 'is') this.preds.push((r) => (v === null ? r[c] != null : r[c] !== v))
    else if (op === 'eq') this.preds.push((r) => r[c] !== v)
    else throw new Error(`fixture db: not(${op}) is not supported`)
    return this
  }
  order(col: string, o: { ascending?: boolean; nullsFirst?: boolean } = {}) {
    const asc = o.ascending !== false
    this.orders.push({ col, asc, nullsFirst: o.nullsFirst ?? !asc })
    return this
  }
  limit(n: number) { this.max = n; return this }
  range(from: number, to: number) { this.from_ = from; this.max = to - from + 1; return this }
  single() { this.mode = 'single'; return this }
  maybeSingle() { this.mode = 'maybe'; return this }

  then<A = Result, B = never>(ok?: ((v: Result) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve().then(() => this.run()).then(ok, bad)
  }

  private match(rows: Row[]) {
    return rows.filter((r) => this.preds.every((p) => p(r)))
  }

  private run(): Result {
    try {
      return this.exec()
    } catch (e) {
      return { data: null, error: { message: (e as Error).message, code: 'FIXTURE' } }
    }
  }

  private shape(rows: Row[]): Result {
    const data = rows.map((r) => this.project(r))
    if (this.mode === 'single') {
      return data.length === 1 ? { data: data[0], error: null } : { data: null, error: { message: `expected one row, got ${data.length}`, code: 'PGRST116' } }
    }
    if (this.mode === 'maybe') return { data: data[0] ?? null, error: null }
    return { data, error: null }
  }

  private project(r: Row): Row {
    if (this.cols === '*') return structuredClone(r)
    const out: Row = {}
    for (const part of splitTop(this.cols)) {
      const m = /^(\w+)(?:!inner)?\((.*)\)$/s.exec(part)
      if (!m) {
        out[part] = structuredClone(r[part])
        continue
      }
      const rel = this.db.opts.relations?.[this.table]?.[m[1]!]
      if (!rel) throw new Error(`unknown relation ${m[1]} on ${this.table}`)
      const target = this.db.rows(rel.table).find((x) => x.id === r[rel.fk])
      const sub = new Query(this.db, rel.table)
      sub.cols = m[2]!
      out[m[1]!] = target ? sub.project(target) : null
    }
    return out
  }

  private exec(): Result {
    const { db, table } = this
    const rows = db.rows(table)
    if (this.op === 'select') {
      let found = this.match(rows)
      // `rel!inner(...)` drops rows whose relation is missing.
      for (const part of splitTop(this.cols === '*' ? '' : this.cols)) {
        const m = /^(\w+)!inner\(/.exec(part)
        if (!m) continue
        const rel = db.opts.relations?.[table]?.[m[1]!]
        if (rel) found = found.filter((r) => db.rows(rel.table).some((x) => x.id === r[rel.fk]))
      }
      const count = found.length
      for (const o of [...this.orders].reverse()) {
        found = [...found].sort((a, b) => {
          const x = a[o.col]
          const y = b[o.col]
          if (x == null || y == null) return x == null && y == null ? 0 : (x == null ? (o.nullsFirst ? -1 : 1) : (o.nullsFirst ? 1 : -1))
          return o.asc ? compare(x, y) : compare(y, x)
        })
      }
      if (this.max !== undefined || this.from_) found = found.slice(this.from_, this.max === undefined ? undefined : this.from_ + this.max)
      if (this.sel.head) return { data: null, error: null, count }
      const res = this.shape(found)
      return this.sel.count ? { ...res, count } : res
    }

    if (this.op === 'insert' || this.op === 'upsert') {
      const out: Row[] = []
      for (const p of this.payload) {
        const existing = this.op === 'upsert' ? rows.find((r) => this.conflict.every((c) => r[c] === p[c])) : undefined
        if (existing) {
          Object.assign(existing, p)
          out.push(existing)
        } else {
          const fresh = this.fill(p)
          rows.push(fresh)
          out.push(fresh)
        }
      }
      db.opts.afterWrite?.(db, table, out)
      return this.returning ? this.shape(out) : { data: null, error: null }
    }

    const hit = this.match(rows)
    if (this.op === 'update') {
      for (const r of hit) Object.assign(r, this.patch)
      db.opts.afterWrite?.(db, table, hit)
      return this.returning ? this.shape(hit) : { data: null, error: null }
    }
    // delete
    const gone = new Set(hit)
    db.tables.set(table, rows.filter((r) => !gone.has(r)))
    return { data: null, error: null }
  }

  private fill(p: Row): Row {
    const base: Row = { id: crypto.randomUUID(), created_at: tick() }
    const extra = this.db.opts.defaults?.[this.table]?.(p) ?? {}
    return { ...base, ...extra, ...p }
  }
}
