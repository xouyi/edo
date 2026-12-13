// Per-account quotas: the numbers, the checks, and the error. Owner accounts are exempt (callers pass `owner`).
// No Nuxt auto-imports here (tests import this file directly).
//
// Where each limit is enforced: projects -> PUT /api/v1/projects/:p; lessons, versions, storage -> the lesson push
// (pre-check before any Storage upload, authoritative re-check inside the SQL function edo_push_quota); activeKeys ->
// POST /api/app/keys; openFeedback -> every route that writes feedback; chatMessagesPerLesson and storage for images -> chat.
// Counts outside the push are checked then inserted without a lock: parallel requests may overshoot by the number of
// requests in flight (the rate limits bound that); the lesson push, the only large writer, is serialised per account.
// Limits that guard rows the browser could insert directly through PostgREST (keys, feedback, chat) are checked by
// the server routes only; the length CHECKs in 20261215000000_quotas.sql bound what one such row can hold.

const MB = 1024 * 1024

export const QUOTA = {
  projects: 20,
  lessons: 300,
  versionsPerLesson: 100,
  /** Lesson files + lesson text + chat text + chat images. Override: EDO_QUOTA_STORAGE_MB. */
  storageBytes: 500 * MB,
  activeKeys: 10,
  openFeedback: 200,
  chatMessagesPerLesson: 2000,
} as const

export interface Limits {
  projects: number
  lessons: number
  versionsPerLesson: number
  storageBytes: number
  activeKeys: number
  openFeedback: number
  chatMessagesPerLesson: number
}

export function quotaLimits(env: Record<string, string | undefined> = process.env): Limits {
  const mb = Number(env.EDO_QUOTA_STORAGE_MB)
  return { ...QUOTA, storageBytes: Number.isFinite(mb) && mb > 0 ? Math.floor(mb * MB) : QUOTA.storageBytes }
}

/** What `edo_usage` returns, camel-cased. */
export interface Usage { projects: number; lessons: number; activeKeys: number; openFeedback: number; storageBytes: number }

export function usageFromRow(r: { projects: number; lessons: number; active_keys: number; open_feedback: number; storage_bytes: number | string }): Usage {
  return { projects: r.projects, lessons: r.lessons, activeKeys: r.active_keys, openFeedback: r.open_feedback, storageBytes: Number(r.storage_bytes) }
}

export type QuotaKind = 'projects' | 'lessons' | 'versions' | 'storage' | 'keys' | 'feedback' | 'chat'

const fmt = (bytes: number) => `${(bytes / MB).toFixed(bytes < 10 * MB ? 1 : 0)} MB`

/** Thrown when a write would pass a limit. `message` names the limit and the current use and is shown to the user as is. */
export class QuotaError extends Error {
  readonly code = 'quota_exceeded'
  readonly status = 413
  constructor(public kind: QuotaKind, used?: number, l: Limits = quotaLimits()) {
    const n = (u: number | undefined, max: number, what: string) => `quota exceeded: ${u === undefined ? 'limit is' : `${u} of`} ${max} ${what}`
    super(
      kind === 'projects' ? n(used, l.projects, 'projects')
      : kind === 'lessons' ? n(used, l.lessons, 'lessons')
      : kind === 'versions' ? n(used, l.versionsPerLesson, 'versions of this lesson')
      : kind === 'keys' ? n(used, l.activeKeys, 'active API keys') + '; revoke one first'
      : kind === 'feedback' ? n(used, l.openFeedback, 'open feedback items') + '; resolve some first'
      : kind === 'chat' ? n(used, l.chatMessagesPerLesson, 'chat messages in this lesson') + '; clear the chat first'
      : `quota exceeded: ${used === undefined ? 'this would pass the storage limit of' : `${fmt(used)} of`} ${fmt(l.storageBytes)} stored`,
    )
  }
}

/** Maps the SQL refusal of edo_push_quota (SQLSTATE EDQ01, `quota_exceeded:<what>`) to a QuotaError, or null for other errors. */
export function quotaFromDb(e: { code?: string; message?: string } | null | undefined): QuotaError | null {
  if (e?.code !== 'EDQ01') return null
  const what = /quota_exceeded:(\w+)/.exec(e.message ?? '')?.[1]
  return new QuotaError(what === 'versions' || what === 'lessons' || what === 'storage' ? what : 'storage')
}

/** Push pre-check, before anything is uploaded. `incomingBytes` = body + quiz + files not stored yet for this lesson. */
export function checkPush(
  usage: Usage,
  p: { newLesson: boolean; lessonVersions: number; incomingBytes: number },
  l: Limits = quotaLimits(),
): void {
  if (p.newLesson && usage.lessons >= l.lessons) throw new QuotaError('lessons', usage.lessons, l)
  if (!p.newLesson && p.lessonVersions >= l.versionsPerLesson) throw new QuotaError('versions', p.lessonVersions, l)
  if (usage.storageBytes + p.incomingBytes > l.storageBytes) throw new QuotaError('storage', usage.storageBytes, l)
}

interface CountQuery extends PromiseLike<{ count?: number | null; error: { message: string } | null }> {}

/**
 * Refuses when the account already has `limit` rows. `query` is a function so an owner never builds it.
 * The count and the later insert are not one transaction (see the top of the file).
 */
export async function enforceCount(owner: boolean, kind: Exclude<QuotaKind, 'storage' | 'versions' | 'lessons'>, query: () => CountQuery): Promise<void> {
  if (owner) return
  const { count, error } = await query()
  if (error) throw error
  const l = quotaLimits()
  const max = { projects: l.projects, keys: l.activeKeys, feedback: l.openFeedback, chat: l.chatMessagesPerLesson }[kind]
  if ((count ?? 0) >= max) throw new QuotaError(kind, count ?? 0, l)
}

/** Open feedback written by people or the tutor (quiz_miss rows are one per question and stay out). */
export function enforceFeedback(db: { from(t: string): any }, who: { id: string; owner: boolean }) {
  return enforceCount(who.owner, 'feedback', () => db.from('feedback').select('id', { count: 'exact', head: true }).eq('user_id', who.id).is('resolved_at', null).neq('kind', 'quiz_miss'))
}
