// A fake Claude client for fixture mode: canned, streamed answers so the tutor, grading, practice questions
// and the refresher can be seen without an API key. It only implements what server/utils/ai.ts calls.
/* eslint-disable @typescript-eslint/no-explicit-any */

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function plainText(c: any): string {
  if (typeof c === 'string') return c
  return (Array.isArray(c) ? c : []).filter((b) => b.type === 'text').map((b) => b.text).join('\n')
}

const DEFAULT_ANSWER = (quoted?: string) => `${quoted ? `About "${quoted.slice(0, 80)}${quoted.length > 80 ? '…' : ''}": ` : 'Good question. '}In short: a request gets its own **context object**, and everything that runs for that request reads it from there instead of from a shared variable.

Here is the smallest version of the idea:

\`\`\`ts
const store = new AsyncLocalStorage<{ requestId: string }>()

export function withContext<T>(requestId: string, run: () => T): T {
  return store.run({ requestId }, run)
}

export const currentRequestId = () => store.getStore()?.requestId
\`\`\`

A few things to keep in mind:

- The store follows \`await\` automatically, so you do not pass it as an argument. The lesson says [AsyncLocalStorage keeps a value that is tied to the chain of asynchronous calls](#passage).
- Two requests that overlap never see each other's value.
- Outside \`run()\`, \`getStore()\` returns \`undefined\`, so handle that case.

| Where | \`getStore()\` |
| --- | --- |
| inside \`run()\` | the context |
| outside \`run()\` | \`undefined\` |

The lesson does not cover performance, but in general the overhead is small for a router like this one.`

type Block = { type: 'text'; text: string } | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> }

interface Turn {
  text: string
  quotes: string[]
  images: number
  imageBytes: number
  /** tool_use names already answered in this turn, with their result text */
  done: { name: string; result: string }[]
}

/** What the learner asked in this turn and which tools were already run (the fake only needs the last real user message onward). */
function turnOf(messages: any[]): Turn {
  let start = -1
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (m.role === 'user' && !(Array.isArray(m.content) && m.content.some((b: any) => b.type === 'tool_result'))) { start = i; break }
  }
  const content = messages[start]?.content
  const blocks: any[] = Array.isArray(content) ? content : [{ type: 'text', text: String(content ?? '') }]
  const quoteBlock = blocks.find((b) => b.type === 'text' && String(b.text).startsWith('<quoted_lesson_passages>'))
  const quotes = quoteBlock ? [...String(quoteBlock.text).matchAll(/<quote>([\s\S]*?)<\/quote>/g)].map((m) => m[1]!) : []
  const imgs = blocks.filter((b) => b.type === 'image')
  const textBlocks = blocks.filter((b) => b.type === 'text' && b !== quoteBlock && !String(b.text).startsWith('('))
  const done: Turn['done'] = []
  const names = new Map<string, string>()
  for (const m of messages.slice(start + 1)) {
    const parts: any[] = Array.isArray(m.content) ? m.content : []
    if (m.role === 'assistant') {
      for (const b of parts) if (b.type === 'tool_use') names.set(b.id, b.name)
    } else {
      for (const b of parts) if (b.type === 'tool_result') done.push({ name: names.get(b.tool_use_id) ?? '', result: plainText(b.content) })
    }
  }
  return { text: textBlocks.map((b) => b.text).join('\n'), quotes, images: imgs.length, imageBytes: imgs.reduce((n, b) => n + Math.round((b.source?.data?.length ?? 0) * 0.75), 0), done }
}

/** The canned tutor: picks a behaviour from the wording of the question so every feature can be tried without a key. */
function script(params: any): { text: string; tool?: { name: string; input: Record<string, unknown> }; web?: { query: string; results: { url: string; title: string }[] } } {
  const t = turnOf(params.messages ?? [])
  const q = t.text.toLowerCase()
  const ran = (n: string) => t.done.find((d) => d.name === n)
  if (t.images && !t.done.length) {
    const kb = Math.max(1, Math.round(t.imageBytes / 1024))
    return { text: `I can see ${t.images > 1 ? `${t.images} images` : 'the image'} you attached (about ${kb} KB${t.images > 1 ? ' in total' : ''}). In the real tutor I would read it now; this is the canned fixture, so I can only confirm it arrived.\n\nIf it is a screenshot of code or an error, paste the text too and I will explain it against this lesson.` }
  }
  if (/\bvideos?\b|youtube|\bwatch\b|tutorial|\btalk\b/.test(q)) {
    if (!ran('find_videos')) return { text: 'Let me look for a good one.', tool: { name: 'find_videos', input: { topic: 'AsyncLocalStorage request context in Node.js' } } }
    return { text: ran('find_videos')!.result.includes('No video could be verified') ? 'I could not verify a video for that, so I will not guess one.' : 'Start with the first one: it is the shortest and shows the idea without extra setup. The others are optional if you want a second explanation. Use "Suggest for this lesson" on a card if you want your agent to add it.' }
  }
  if (/\bweb\b|online|internet|latest|release notes|look (it )?up|current version/.test(q)) {
    return {
      text: 'From the web: Node.js has kept `AsyncLocalStorage` in `node:async_hooks` since v13.10 and it is stable today, and Bun implements the same API. Your lesson uses exactly that import, so nothing in it is out of date.\n\nThe lesson itself does not cover versions, so this part is from the web, not from your lesson.',
      web: { query: 'AsyncLocalStorage stable node bun support', results: [{ url: 'https://nodejs.org/api/async_context.html', title: 'Asynchronous context tracking | Node.js documentation' }, { url: 'https://bun.sh/docs/runtime/nodejs-apis', title: 'Node.js compatibility | Bun docs' }, { url: 'https://github.com/nodejs/node/pull/26540', title: 'async_hooks: add AsyncLocalStorage by puzpuzpuz' }] },
    }
  }
  if (/\bquiz\b|test me/.test(q)) {
    if (!ran('quiz_me')) return { text: 'Sure, here is one on what we just covered.', tool: { name: 'quiz_me', input: { focus: t.quotes[0] ?? 'the main idea of the lesson' } } }
    return { text: 'Take your time. I will grade it when you answer.' }
  }
  if (/tell (the|my) agent|unclear|send this|save (a )?note|does not make sense|did not get/.test(q)) {
    if (!ran('save_note')) return { text: '', tool: { name: 'save_note', input: { kind: 'confused', quote: t.quotes[0] ?? '', comment: `The learner found this unclear: ${(t.quotes[0] ?? t.text).slice(0, 160)}. A simpler explanation with a small example would help.` } } }
    return { text: 'Done, I saved that for your agent. It will see it the next time it revises this lesson, and you can undo it below.' }
  }
  if (/new lesson|request a lesson|another lesson on/.test(q)) {
    if (!ran('request_lesson')) return { text: '', tool: { name: 'request_lesson', input: { topic: 'Cancelling in-flight requests with AbortSignal', why: 'It came up while talking about request context and timeouts.' } } }
    return { text: 'Requested. Your agent will see it with the rest of your feedback.' }
  }
  if (/read next|other lessons|related|search|connect|builds on|what next/.test(q)) {
    if (!ran('search_lessons')) return { text: '', tool: { name: 'search_lessons', input: { query: 'middleware context request' } } }
    const found = (() => { try { return JSON.parse(/<search_results[^>]*>\n([\s\S]*?)\n<\/search_results>/.exec(ran('search_lessons')!.result)?.[1] ?? '[]') as { project: string; lesson: string; title: string; path: string; current?: boolean }[] } catch { return [] } })()
    const pick = found.find((f) => !f.current)
    if (!ran('read_lesson')) return pick ? { text: '', tool: { name: 'read_lesson', input: { project: pick.project, lesson: pick.lesson } } } : { text: 'None of your other lessons covers this yet. I can ask your agent for one if you like.' }
    return { text: `This lesson builds on [${pick?.title ?? 'another lesson'}](${pick?.path ?? '/projects'}): that one shows how a request travels through the chain, and this one is about what travels *with* it.\n\nA good order: read that one first, then come back to [the part about the chain of asynchronous calls](#passage).` }
  }
  return { text: DEFAULT_ANSWER(t.quotes[0]) }
}

function streamOf(params: any, opts?: { signal?: AbortSignal }) {
  const { text, tool, web } = script(params)
  const id = `toolu_${Math.random().toString(36).slice(2, 10)}`
  const content: Block[] = []
  if (text) content.push({ type: 'text', text })
  if (tool) content.push({ type: 'tool_use', id, name: tool.name, input: tool.input })
  const webBlocks: any[] = web ? [
    { type: 'server_tool_use', id: `srvtoolu_${id}`, name: 'web_search', input: { query: web.query } },
    { type: 'web_search_tool_result', tool_use_id: `srvtoolu_${id}`, content: web.results.map((r) => ({ type: 'web_search_result', ...r })) },
  ] : []
  const chunks = text.match(/[\s\S]{1,14}/g) ?? []
  const noTools = params.tool_choice?.type === 'none'
  return {
    async *[Symbol.asyncIterator]() {
      await sleep(450)
      if (web) {
        yield { type: 'content_block_start', content_block: { type: 'server_tool_use', id: `srvtoolu_${id}`, name: 'web_search' } }
        await sleep(900)
      }
      for (const c of chunks) {
        if (opts?.signal?.aborted) return
        await sleep(30)
        yield { type: 'content_block_delta', delta: { type: 'text_delta', text: c } }
      }
      if (tool && !noTools) {
        await sleep(250)
        yield { type: 'content_block_start', content_block: { type: 'tool_use', id, name: tool.name } }
        await sleep(350)
      }
    },
    async finalMessage() {
      return { stop_reason: tool && !noTools ? 'tool_use' : 'end_turn', content: noTools ? content.filter((b) => b.type === 'text') : [...webBlocks, ...content], usage: { output_tokens: Math.ceil(text.length / 4) } }
    },
  }
}

const SUMMARY = `- A request gets its own context; handlers read it instead of using shared state.
- \`AsyncLocalStorage.run()\` opens the scope, \`getStore()\` reads it anywhere below.
- The scope follows \`await\`, timers and promises, so overlapping requests stay separate.
- Outside the scope \`getStore()\` is \`undefined\`: always handle that case.
- Set the context in the first middleware so every later step can rely on it.`

const PRACTICE = {
  questions: [
    {
      type: 'single',
      prompt: 'What does AsyncLocalStorage.getStore() return outside of run()?',
      options: ['An empty object', 'undefined', 'The last request context', 'It throws an error'],
      answer_indexes: [1],
      answer_text: '',
      explanation: 'Outside a scope there is no store, so the value is undefined.',
    },
    {
      type: 'multi',
      prompt: 'Which of these keep the request context available? Pick all that apply.',
      options: ['An await inside the handler', 'A setTimeout callback created inside run()', 'A new Worker thread', 'A promise chain started inside run()'],
      answer_indexes: [0, 1, 3],
      answer_text: '',
      explanation: 'The store follows async continuations in the same thread. A Worker has its own isolate and does not share it.',
    },
    {
      type: 'open',
      prompt: 'Why is a module-level variable a bad place for per-request state?',
      options: [],
      answer_indexes: [],
      answer_text: 'Concurrent requests overwrite each other because they share the same variable.',
      explanation: 'The server handles many requests at once; shared state leaks between them.',
    },
  ],
}

function grade(text: string): { grade: string; feedback: string } {
  const n = text.length
  if (n > 120) return { grade: 'correct', feedback: 'Good: you named the key idea and gave a reason.' }
  if (n > 40) return { grade: 'partial', feedback: 'You have part of it. Say why the shared variable breaks with overlapping requests.' }
  return { grade: 'incorrect', feedback: 'Too short to tell. Explain what goes wrong when two requests overlap.' }
}

function message(text: string): any {
  return { stop_reason: 'end_turn', content: [{ type: 'text', text }] }
}

export function fakeClaude(): any {
  return {
    messages: {
      stream: streamOf,
      async create(params: any) {
        await sleep(700)
        if ((params.tools ?? []).some((t: any) => t.name === 'web_search')) {
          // find_videos' inner search: candidates are the search RESULTS; one is dead and one is not YouTube, to show the server-side filter.
          const urls = ['https://www.youtube.com/watch?v=jNQXAC9IVRw', 'https://www.youtube.com/watch?v=aaaaaaaaaaa', 'https://example.com/not-a-video', 'https://youtu.be/aqz-KE-bpKQ', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ']
          return {
            stop_reason: 'end_turn',
            content: [
              { type: 'web_search_tool_result', tool_use_id: 'srvtoolu_fixture', content: urls.map((url) => ({ type: 'web_search_result', url, title: url })) },
              { type: 'text', text: 'https://www.youtube.com/watch?v=jNQXAC9IVRw | A very short clip: a good first look at how little a demo needs.\nhttps://youtu.be/aqz-KE-bpKQ | A longer open film used as a second example.' },
            ],
          }
        }
        const schema = params.output_config?.format?.schema
        if (schema?.properties?.grade) {
          const learner = /<learner_answer>([\s\S]*?)<\/learner_answer>/.exec(String(params.messages?.[0]?.content))?.[1] ?? ''
          return message(JSON.stringify(grade(learner.trim())))
        }
        if (schema?.properties?.questions) return message(JSON.stringify(PRACTICE))
        return message(SUMMARY)
      },
    },
  }
}
