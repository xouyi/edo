// A fake Claude client for fixture mode: canned, streamed answers so the tutor, grading, practice questions
// and the refresher can be seen without an API key. It only implements what server/utils/ai.ts calls.
/* eslint-disable @typescript-eslint/no-explicit-any */

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function tutorAnswer(params: any): string {
  const last = String(params.messages?.at(-1)?.content ?? '')
  const quoted = /^From the lesson:\n> (.+?)\n\n/s.exec(last)?.[1]
  const intro = quoted
    ? `You asked about the passage "${quoted.slice(0, 90)}${quoted.length > 90 ? '…' : ''}".`
    : 'Good question.'
  return `${intro} In short: a request gets its own **context object**, and everything that runs for that request reads it from there instead of from a shared variable.

Here is the smallest version of the idea:

\`\`\`ts
const store = new AsyncLocalStorage<{ requestId: string }>()

export function withContext<T>(requestId: string, run: () => T): T {
  return store.run({ requestId }, run)
}

export const currentRequestId = () => store.getStore()?.requestId
\`\`\`

A few things to keep in mind:

- The store follows \`await\` automatically, so you do not pass it as an argument.
- Two requests that overlap never see each other's value.
- Outside \`run()\`, \`getStore()\` returns \`undefined\`, so handle that case.

The lesson does not cover performance, but in general the overhead is small for a router like this one.`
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
      stream(params: any, opts?: { signal?: AbortSignal }) {
        const text = tutorAnswer(params)
        const chunks = text.match(/[\s\S]{1,14}/g) ?? []
        const stream = {
          async *[Symbol.asyncIterator]() {
            await sleep(500)
            for (const c of chunks) {
              if (opts?.signal?.aborted) return
              await sleep(35)
              yield { type: 'content_block_delta', delta: { type: 'text_delta', text: c } }
            }
          },
          async finalMessage() {
            return { stop_reason: 'end_turn' }
          },
        }
        return stream
      },
      async create(params: any) {
        await sleep(700)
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
