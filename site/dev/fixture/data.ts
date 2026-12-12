// The in-memory data set for fixture mode: one project, six lessons in varied states, review history.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createHash } from 'node:crypto'
import { MemoryDb, tick, type Row } from './db'
import { SAMPLE_LESSONS } from './content'

export const FIXTURE_USER = { id: '00000000-0000-4000-8000-00000000f1c5', email: 'sample@edo.test' }
export const PROJECT_SLUG = 'pocket-router'

const DAY = 86_400_000
const iso = (ms: number) => new Date(ms).toISOString()
/** `days` ago at the given local hour (server clock). */
function ago(days: number, hour = 9, minute = 0) {
  const d = new Date()
  d.setDate(d.getDate() - days)
  d.setHours(hour, minute, 0, 0)
  return d.getTime()
}
const sha = (s: string) => createHash('sha256').update(s).digest('hex')

function svg(title: string, steps: string[]) {
  const w = 120
  const gap = 36
  const width = steps.length * w + (steps.length - 1) * gap + 40
  const boxes = steps
    .map((s, i) => {
      const x = 20 + i * (w + gap)
      const arrow = i < steps.length - 1 ? `<path d="M${x + w + 6} 86 h${gap - 12}" stroke="#7d8ba8" stroke-width="2" marker-end="url(#a)"/>` : ''
      return `<rect x="${x}" y="52" width="${w}" height="68" rx="10" fill="#7d8ba8" fill-opacity="0.16" stroke="#7d8ba8" stroke-width="1.5"/><text x="${x + w / 2}" y="92" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#7d8ba8" font-weight="600">${s}</text>${arrow}`
    })
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 150" role="img" aria-label="${title}"><defs><marker id="a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#7d8ba8"/></marker></defs><text x="20" y="28" font-family="system-ui,sans-serif" font-size="13" fill="#7d8ba8">${title}</text>${boxes}</svg>`
}

const SVGS: Record<string, string> = {
  'request-flow': svg('Request flow', ['Socket', 'Router', 'Handler', 'Response']),
  onion: svg('Middleware onion', ['logger', 'errors', 'auth', 'handler']),
  'context-flow': svg('Two requests, two contexts', ['Request A', 'run(ctxA)', 'run(ctxB)', 'Request B']),
}

const DEMO_HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Two requests, one server</title>
<style>body{font:16px/1.5 system-ui,sans-serif;margin:0;padding:16px;color:#1a2233;background:#fff}h1{font-size:18px;margin:0 0 4px}p{margin:0 0 12px;color:#4a5568}
button{font:inherit;padding:10px 14px;border-radius:8px;border:1px solid #98a2b3;background:#eef2f7;margin:0 8px 8px 0;min-height:44px}
.lane{border:1px solid #cbd5e1;border-radius:10px;padding:10px;margin-bottom:10px}.lane b{display:block;margin-bottom:6px}li{margin:2px 0}</style></head>
<body><h1>Two requests, one server</h1><p>Start two requests. They overlap, but each keeps its own context id.</p>
<button id="a">Start request A</button><button id="b">Start request B</button><button id="r">Reset</button>
<div class="lane"><b>Request A</b><ul id="la"></ul></div><div class="lane"><b>Request B</b><ul id="lb"></ul></div>
<script>
var steps=['received','auth ok','db query','rendered'];
function run(name,id){var ul=document.getElementById(id);var ctx=name+'-'+Math.floor(Math.random()*900+100);var i=0;
(function tick(){if(i>=steps.length)return;var li=document.createElement('li');li.textContent='['+ctx+'] '+steps[i++];ul.appendChild(li);setTimeout(tick,500+Math.random()*500)})()}
document.getElementById('a').onclick=function(){run('A','la')};document.getElementById('b').onclick=function(){run('B','lb')};
document.getElementById('r').onclick=function(){document.getElementById('la').innerHTML='';document.getElementById('lb').innerHTML=''};
</script></body></html>`

const sizeOf = (s: string) => new TextEncoder().encode(s).length

export interface FixtureStore {
  db: MemoryDb
  files: Map<string, Blob>
}

export function storageKey(project: string, lesson: string, f: { path: string; sha256: string }) {
  const ext = f.path.slice(f.path.lastIndexOf('.')).toLowerCase()
  return `${FIXTURE_USER.id}/${project}/${lesson}/${f.sha256}${ext}`
}

export function buildFixture(): FixtureStore {
  const uid = FIXTURE_USER.id
  const files = new Map<string, Blob>()
  const projectId = crypto.randomUUID()
  const t0 = ago(14)

  const lessons: Row[] = []
  const versions: Row[] = []
  const cards: Row[] = []
  const idOf = new Map<string, string>() // lesson slug -> id

  SAMPLE_LESSONS.forEach((s, idx) => {
    const lessonId = crypto.randomUUID()
    idOf.set(s.slug, lessonId)
    let currentVersion = ''
    s.bodies.forEach((body, vi) => {
      const versionId = crypto.randomUUID()
      const used = [...body.matchAll(/assets\/([a-z-]+)\.svg/g)].map((m) => m[1]!)
      const fileList: Row[] = used.map((name) => {
        const content = SVGS[name]!
        const f = { path: `assets/${name}.svg`, sha256: sha(content), size: sizeOf(content), contentType: 'image/svg+xml' }
        files.set(storageKey(PROJECT_SLUG, s.slug, f), new Blob([content], { type: f.contentType }))
        return f
      })
      for (const h of s.html ?? []) {
        const f = { path: h.file, sha256: sha(DEMO_HTML), size: sizeOf(DEMO_HTML), contentType: 'text/html' }
        files.set(storageKey(PROJECT_SLUG, s.slug, f), new Blob([DEMO_HTML], { type: f.contentType }))
        fileList.push(f)
      }
      const frontmatter = {
        title: s.title,
        summary: s.summary,
        tags: s.tags,
        level: s.level,
        minutes: s.minutes,
        kind: s.kind,
        order: idx + 1,
        videos: s.videos ?? [],
        html: s.html ?? [],
        sources: s.sources ?? [],
        created: iso(t0 + idx * DAY).slice(0, 10),
      }
      versions.push({
        id: versionId,
        user_id: uid,
        lesson_id: lessonId,
        version: vi + 1,
        content_hash: sha(body),
        frontmatter,
        body,
        quiz: { questions: s.questions },
        files: fileList,
        change_note: s.changeNotes[vi] ?? null,
        created_at: iso(t0 + idx * DAY + vi * 3 * DAY),
      })
      currentVersion = versionId
    })
    lessons.push({
      id: lessonId,
      user_id: uid,
      project_id: projectId,
      slug: s.slug,
      current_version_id: currentVersion,
      version: s.bodies.length,
      title: s.title,
      summary: s.summary,
      tags: s.tags,
      level: s.level,
      minutes: s.minutes,
      kind: s.kind,
      sort_order: idx + 1,
      created_at: iso(t0 + idx * DAY),
      updated_at: iso(t0 + idx * DAY),
    })
    // Cards are due only for lessons that were finished (the two first).
    const finished = idx < 2
    s.questions.forEach((q, qi) => {
      cards.push({
        id: crypto.randomUUID(),
        user_id: uid,
        lesson_id: lessonId,
        question_id: q.id,
        due_at: finished ? iso(ago(0, 7, qi)) : null,
        interval_days: finished ? 1 : 0,
        ease: 2.5,
        reps: finished ? 1 : 0,
        lapses: 0,
        active: true,
        created_at: iso(t0),
      })
    })
  })

  const progress: Row[] = [
    { id: crypto.randomUUID(), user_id: uid, lesson_id: idOf.get('how-routing-works'), status: 'done', last_version_read: 1, scroll_position: 1, started_at: iso(ago(8)), finished_at: iso(ago(7, 20)), updated_at: iso(ago(7, 20)) },
    { id: crypto.randomUUID(), user_id: uid, lesson_id: idOf.get('middleware-chain'), status: 'done', last_version_read: 1, scroll_position: 1, started_at: iso(ago(4)), finished_at: iso(ago(1, 21, 10)), updated_at: iso(ago(1, 21, 10)) },
    // In progress: touched earlier today, 42 % through a 9 minute lesson.
    { id: crypto.randomUUID(), user_id: uid, lesson_id: idOf.get('async-context'), status: 'reading', last_version_read: 1, scroll_position: 0.42, started_at: iso(ago(0, 7, 40)), finished_at: null, updated_at: iso(ago(0, 7, 52)) },
  ]

  const feedback: Row[] = [
    { id: crypto.randomUUID(), user_id: uid, lesson_id: idOf.get('how-routing-works'), version: 1, kind: 'confused', quote: 'Compiling early means a request only costs one regex test per route.', comment: null, created_at: iso(ago(2, 18)), resolved_at: null },
    { id: crypto.randomUUID(), user_id: uid, lesson_id: idOf.get('how-routing-works'), version: 1, kind: 'note', quote: null, comment: 'An example with two routes that overlap would help here.', created_at: iso(ago(2, 18, 5)), resolved_at: null },
  ]

  const chat: Row[] = [
    { id: crypto.randomUUID(), user_id: uid, lesson_id: idOf.get('async-context'), version: 1, role: 'user', content: 'Does this work the same in Bun as in Node?', created_at: iso(ago(0, 7, 45)) },
    { id: crypto.randomUUID(), user_id: uid, lesson_id: idOf.get('async-context'), version: 1, role: 'assistant', content: 'Yes. Bun implements `AsyncLocalStorage` from `node:async_hooks`, so the code in this lesson runs unchanged.\n\nThe lesson does not cover it, but in general the behaviour around `await`, timers and promises matches Node.', created_at: iso(ago(0, 7, 46)) },
  ]

  // Review history: reviews on several past days (with a gap three days ago) and a few earlier today.
  const reviews: Row[] = []
  const reviewDays: [number, number][] = [[0, 4], [1, 6], [2, 3], [4, 5], [5, 2], [6, 6], [7, 3], [8, 4], [10, 5]]
  let n = 0
  for (const [day, count] of reviewDays) {
    for (let i = 0; i < count; i++) {
      const card = cards[(n++) % 6]!
      const good = (n * 7) % 5 !== 0
      reviews.push({ id: crypto.randomUUID(), user_id: uid, card_id: card.id, version: 1, answer: 0, correct: good, grade: good ? 4 : 1, created_at: iso(ago(day, 8 + i, i * 7)) })
    }
  }

  const db = new MemoryDb(
    {
      api_keys: [{ id: crypto.randomUUID(), user_id: uid, name: 'laptop', prefix: 'edo_Fx3kQ9', key_hash: sha('sample'), created_at: iso(ago(12)), last_used_at: iso(ago(1)), revoked_at: null }],
      projects: [{ id: projectId, user_id: uid, slug: PROJECT_SLUG, title: 'Pocket Router', description: 'A tiny HTTP router for Bun: patterns, middleware, request context and validation. Sample data for design work.', language: 'en', created_at: iso(t0), updated_at: iso(t0) }],
      lessons,
      lesson_versions: versions,
      progress,
      feedback,
      quiz_cards: cards,
      quiz_reviews: reviews,
      chat_messages: chat,
    },
    {
      relations: { quiz_cards: { lessons: { fk: 'lesson_id', table: 'lessons' } } },
      defaults: {
        progress: () => ({ status: 'unread', last_version_read: null, scroll_position: 0, started_at: null, finished_at: null, updated_at: tick() }),
        feedback: () => ({ resolved_at: null, quote: null, comment: null }),
        quiz_cards: () => ({ due_at: null, interval_days: 0, ease: 2.5, reps: 0, lapses: 0, active: true }),
        api_keys: () => ({ last_used_at: null, revoked_at: null }),
        projects: () => ({ description: '', language: 'en' }),
        chat_messages: () => ({ quotes: [], images: [], activity: [] }),
      },
      // The database trigger from the review_scheduling migration: finishing a lesson schedules its cards.
      afterWrite(d, table, rows) {
        if (table !== 'progress') return
        for (const p of rows) {
          if (p.status !== 'done') continue
          for (const c of d.rows('quiz_cards')) {
            if (c.lesson_id === p.lesson_id && c.due_at === null) c.due_at = iso(Date.now() + Math.max(c.interval_days, 1) * DAY)
          }
        }
      },
    },
  )
  // EDO_FIXTURE_EMPTY=1: a brand-new account (no project, lesson, review) for looking at the empty states. The API key stays.
  if (process.env.EDO_FIXTURE_EMPTY === '1') {
    for (const t of ['projects', 'lessons', 'lesson_versions', 'progress', 'feedback', 'quiz_cards', 'quiz_reviews', 'chat_messages']) db.rows(t).length = 0
    files.clear()
  }
  return { db, files }
}
