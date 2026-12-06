// Sample lessons for fixture mode: a made-up project, written the way the edo agents write lessons.
/* eslint-disable @typescript-eslint/no-explicit-any */

export interface SampleQuestion { id: string; type: 'single' | 'multi' | 'open'; prompt: string; options?: string[]; answer: number | number[] | string; explanation?: string }
export interface SampleLesson {
  slug: string
  title: string
  summary: string
  tags: string[]
  level: 'beginner' | 'intermediate' | 'advanced'
  minutes: number
  kind: 'project' | 'research'
  bodies: string[]
  changeNotes: (string | null)[]
  questions: SampleQuestion[]
  videos?: { url: string; title: string; channel?: string; why?: string }[]
  sources?: { url: string; title: string }[]
  html?: { file: string; title: string }[]
}

const diagram = (name: string) => `assets/${name}.svg`

export const SAMPLE_LESSONS: SampleLesson[] = [
  {
    slug: 'how-routing-works',
    title: 'How a request finds its handler',
    summary: 'Follow one URL through the router: how patterns are compiled, matched and turned into params.',
    tags: ['routing', 'basics'],
    level: 'beginner',
    minutes: 6,
    kind: 'project',
    changeNotes: [null],
    bodies: [`The router in \`src/router.ts\` has one job: given a method and a path, pick the handler and the params. This lesson follows a single request, \`GET /users/42\`, from the socket to the handler.

![How a request travels through the router](${diagram('request-flow')})

## Patterns become regular expressions

When you write \`router.get('/users/:id', handler)\`, nothing is matched yet. The pattern is **compiled once**, at registration time:

\`\`\`ts
function compile(pattern: string) {
  const names: string[] = []
  const source = pattern.replace(/:([a-z]+)/gi, (_, name) => {
    names.push(name)
    return '([^/]+)'
  })
  return { regex: new RegExp(\`^\${source}$\`), names }
}
\`\`\`

Compiling early means a request only costs one regex test per route. The \`names\` array remembers which capture group belongs to which param.

## Matching, in order

Routes are tried in the order they were registered. The first match wins:

| Pattern | Request | Matches | Params |
| --- | --- | --- | --- |
| \`/users\` | \`GET /users\` | yes | none |
| \`/users/:id\` | \`GET /users/42\` | yes | \`{ id: "42" }\` |
| \`/users/:id\` | \`GET /users/42/posts\` | no | none |
| \`/files/:name\` | \`GET /files/a.txt\` | yes | \`{ name: "a.txt" }\` |

Notice that params are always **strings**. Converting \`"42"\` to a number is the handler's job (or the validation layer's, see a later lesson).

## What happens on a miss

If no route matches, the router returns \`null\` and the server answers with a 404. It never throws: a missing route is normal traffic, not an error.

> Registration order matters. Put specific routes before general ones, or the general one will swallow the request.

### A quick check

Try to predict which handler runs for \`GET /users/new\` when \`/users/:id\` was registered before \`/users/new\`. The answer is in the quiz.`],
    questions: [
      { id: 'param-type', type: 'single', prompt: 'What type does a captured route param like :id have inside the handler?', options: ['number', 'string', 'It depends on the value', 'unknown'], answer: 1, explanation: 'Captures come out of a regular expression, so they are always strings.' },
      { id: 'compile-when', type: 'multi', prompt: 'Which statements about compiling patterns are true?', options: ['It happens once, at registration', 'It happens again for every request', 'It remembers the param names', 'It needs the request URL'], answer: [0, 2], explanation: 'compile() runs when you call router.get(); the names array maps capture groups to params.' },
      { id: 'miss', type: 'open', prompt: 'What does the router do when no route matches, and why is that not an exception?', answer: 'It returns null and the server answers 404. A missing route is ordinary traffic, not a bug.', explanation: 'Exceptions are for unexpected failures.' },
    ],
  },
  {
    slug: 'middleware-chain',
    title: 'The middleware chain, step by step',
    summary: 'Each middleware wraps the next one. See how next() builds an onion and where errors travel.',
    tags: ['middleware', 'control-flow'],
    level: 'intermediate',
    minutes: 7,
    kind: 'project',
    changeNotes: [null, 'Added a section on error order and a diagram of the onion.'],
    bodies: [`A middleware is a function that receives the request and a \`next\` function. Calling \`next()\` runs the rest of the chain.

## The shape

\`\`\`ts
type Middleware = (ctx: Context, next: () => Promise<void>) => Promise<void>

const logger: Middleware = async (ctx, next) => {
  const start = performance.now()
  await next()
  console.log(ctx.method, ctx.path, Math.round(performance.now() - start), 'ms')
}
\`\`\`

Code **before** \`await next()\` runs on the way in; code **after** it runs on the way out.

## Composing

\`compose()\` folds the list into one function. Each step calls the next one by index:

\`\`\`ts
export function compose(list: Middleware[]): Middleware {
  return (ctx, last) => {
    let i = -1
    const dispatch = (n: number): Promise<void> => {
      if (n <= i) return Promise.reject(new Error('next() called twice'))
      i = n
      const fn = n === list.length ? last : list[n]
      return fn ? fn(ctx, () => dispatch(n + 1)) : Promise.resolve()
    }
    return dispatch(0)
  }
}
\`\`\`

The \`i\` guard catches a middleware that calls \`next()\` twice, a bug that is very hard to see otherwise.`,
    `A middleware is a function that receives the request and a \`next\` function. Calling \`next()\` runs the rest of the chain.

![The middleware onion](${diagram('onion')})

## The shape

\`\`\`ts
type Middleware = (ctx: Context, next: () => Promise<void>) => Promise<void>

const logger: Middleware = async (ctx, next) => {
  const start = performance.now()
  await next()
  console.log(ctx.method, ctx.path, Math.round(performance.now() - start), 'ms')
}
\`\`\`

Code **before** \`await next()\` runs on the way in; code **after** it runs on the way out.

## Composing

\`compose()\` folds the list into one function. Each step calls the next one by index:

\`\`\`ts
export function compose(list: Middleware[]): Middleware {
  return (ctx, last) => {
    let i = -1
    const dispatch = (n: number): Promise<void> => {
      if (n <= i) return Promise.reject(new Error('next() called twice'))
      i = n
      const fn = n === list.length ? last : list[n]
      return fn ? fn(ctx, () => dispatch(n + 1)) : Promise.resolve()
    }
    return dispatch(0)
  }
}
\`\`\`

The \`i\` guard catches a middleware that calls \`next()\` twice, a bug that is very hard to see otherwise.

## Where errors travel

An error thrown deep in the chain rejects every promise above it, so a middleware near the top can catch everything below it:

\`\`\`ts
const errors: Middleware = async (ctx, next) => {
  try {
    await next()
  } catch (e) {
    ctx.status = e instanceof HttpError ? e.status : 500
    ctx.body = { error: ctx.status === 500 ? 'internal error' : (e as Error).message }
  }
}
\`\`\`

**Order matters**: \`errors\` must come first. A middleware registered before it is not protected.

| Position | Protected by \`errors\`? |
| --- | --- |
| Before \`errors\` | No |
| After \`errors\` | Yes |
| The route handler | Yes |`],
    questions: [
      { id: 'next-twice', type: 'single', prompt: 'What does compose() do when a middleware calls next() twice?', options: ['Runs the rest of the chain twice', 'Ignores the second call', 'Rejects with an error', 'Skips the handler'], answer: 2, explanation: 'The index guard `n <= i` rejects the promise.' },
      { id: 'error-order', type: 'multi', prompt: 'Which of these are protected by the errors middleware?', options: ['A middleware registered after it', 'A middleware registered before it', 'The route handler', 'The socket layer'], answer: [0, 2], explanation: 'Only code that runs inside its await next() is covered.' },
      { id: 'onion', type: 'open', prompt: 'Explain in your own words what runs "on the way in" and "on the way out" of a middleware.', answer: 'Code before await next() runs on the way in, before the rest of the chain; code after it runs on the way out, once the chain has finished.', explanation: 'That is the onion model.' },
    ],
  },
  {
    slug: 'async-context',
    title: 'Carrying request state with AsyncLocalStorage',
    summary: 'Per-request data without passing it through every function: how AsyncLocalStorage follows await, and where it stops.',
    tags: ['async', 'context', 'node'],
    level: 'advanced',
    minutes: 9,
    kind: 'project',
    changeNotes: [null],
    videos: [
      { url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw', title: 'Async context in plain words', channel: 'Sample Channel', why: 'A ten minute walk through the same idea with a different example.' },
    ],
    sources: [
      { url: 'https://nodejs.org/api/async_context.html', title: 'Node.js docs: Asynchronous context tracking' },
      { url: 'https://bun.sh/docs', title: 'Bun docs' },
    ],
    html: [{ file: 'html/queue-demo.html', title: 'Two requests, one server (interactive)' }],
    bodies: [`Every handler in the router needs to know *which request it is serving*: for logging, for auth, for tracing. This lesson shows how \`src/context.ts\` solves that without threading a \`ctx\` argument through every function.

![Two overlapping requests keep separate contexts](${diagram('context-flow')})

## The problem with a shared variable

The obvious first attempt is a module-level variable:

\`\`\`ts
let currentRequest: Request | undefined

export async function handle(req: Request) {
  currentRequest = req
  await authenticate()   // yields to the event loop here
  return render()        // currentRequest may now be someone else's request
}
\`\`\`

JavaScript runs one thing at a time, but \`await\` hands control back to the event loop. If request B arrives while request A is waiting, B overwrites the variable and A continues with **the wrong request**. Under light load the bug never shows up, which is what makes it dangerous.

## What AsyncLocalStorage does

\`AsyncLocalStorage\` keeps a value that is tied to the *chain of asynchronous calls* started inside \`run()\`, not to the module. Anything that happens below \`run()\` (awaits, timers, promise callbacks) sees the same value, and a different chain sees its own.

\`\`\`ts
import { AsyncLocalStorage } from 'node:async_hooks'

interface RequestContext {
  id: string
  startedAt: number
  userId?: string
}

const store = new AsyncLocalStorage<RequestContext>()

export function runWithContext<T>(ctx: RequestContext, fn: () => T): T {
  return store.run(ctx, fn)
}

export function context(): RequestContext {
  const ctx = store.getStore()
  if (!ctx) throw new Error('context() called outside a request')
  return ctx
}
\`\`\`

The server wraps the whole pipeline once, at the edge:

\`\`\`ts
Bun.serve({
  fetch(req) {
    return runWithContext({ id: crypto.randomUUID(), startedAt: Date.now() }, () => pipeline(req))
  },
})
\`\`\`

From then on any function can call \`context()\`, however deep it is.

## What it follows, and what it does not

| Situation | Context available? | Why |
| --- | --- | --- |
| \`await\` inside the handler | Yes | Same async chain |
| \`setTimeout\` created in the handler | Yes | The timer remembers its creator |
| \`.then()\` callbacks | Yes | Promise continuations are tracked |
| A \`Worker\` thread | No | Separate isolate, nothing is shared |
| An event emitter created *before* \`run()\` | Depends | The callback runs in the emitter's context, not the emitter's listener's |
| Code after \`store.exit()\` | No | You left the scope on purpose |

The emitter row is the one that bites. A listener added inside \`run()\` still runs in the context of whoever calls \`emit()\`.

## Setting values later

The context object is mutable on purpose. The auth middleware fills in \`userId\` once it knows it:

\`\`\`ts
export const auth: Middleware = async (ctx, next) => {
  context().userId = await verifyToken(ctx.headers.get('authorization'))
  await next()
}
\`\`\`

Everything after \`auth\` can now log \`context().userId\` without receiving it as an argument.

### Two rules to keep it safe

1. **Never store the context object in a module variable.** That brings back the original bug.
2. **Treat \`context()\` as read-mostly.** If many middlewares write to it, the order they run in becomes part of your API.

## Cost

The overhead is small, but it is not zero: each promise created inside \`run()\` carries a pointer to the store. For a router that handles thousands of requests per second this is far below the noise of the network.

## Testing code that uses context

In a unit test there is no server, so there is no \`run()\`. Wrap the code under test:

\`\`\`ts
import { test, expect } from 'bun:test'

test('handler logs the request id', async () => {
  const lines: string[] = []
  await runWithContext({ id: 'test-1', startedAt: 0 }, async () => {
    await handler({ log: (l) => lines.push(l) })
  })
  expect(lines[0]).toContain('test-1')
})
\`\`\`

That is the whole feature. The next lesson builds request validation on top of it.`],
    questions: [
      { id: 'outside-run', type: 'single', prompt: 'What happens when context() is called outside of run(), in the code above?', options: ['It returns an empty object', 'It returns the last context', 'It throws an error', 'It returns undefined'], answer: 2, explanation: 'getStore() is undefined there, and context() turns that into an explicit error.' },
      { id: 'still-works', type: 'multi', prompt: 'In which situations does the request context stay available?', options: ['After an await in the handler', 'In a setTimeout created inside the handler', 'Inside a Worker thread', 'In a .then() callback'], answer: [0, 1, 3], explanation: 'Workers have a separate isolate. The others stay in the same async chain.' },
      { id: 'why-not-global', type: 'open', prompt: 'Why is a module-level currentRequest variable unsafe, even though JavaScript is single-threaded?', answer: 'Because await yields to the event loop: another request can overwrite the variable while the first one is waiting, so the first request continues with the wrong data.', explanation: 'Single-threaded does not mean sequential.' },
    ],
  },
  {
    slug: 'request-validation',
    title: 'Validating input before it reaches a handler',
    summary: 'Parse, do not trust: a schema in front of every handler turns unknown input into a typed value.',
    tags: ['validation', 'zod'],
    level: 'intermediate',
    minutes: 5,
    kind: 'project',
    changeNotes: [null],
    bodies: [`A handler should never see raw input. \`src/validate.ts\` puts a schema in front of it, so the handler receives a typed value or never runs at all.

## One function, three sources

\`\`\`ts
export function validate<S extends z.ZodTypeAny>(schema: S, source: 'query' | 'body' | 'params'): Middleware {
  return async (ctx, next) => {
    const result = schema.safeParse(ctx[source])
    if (!result.success) throw new HttpError(400, 'Invalid ' + source, result.error.issues)
    ctx.valid[source] = result.data
    await next()
  }
}
\`\`\`

Use it as part of the route:

\`\`\`ts
router.post('/users', validate(createUser, 'body'), async (ctx) => {
  const user = ctx.valid.body // typed as { email: string; name: string }
  ctx.status = 201
  ctx.body = await users.create(user)
})
\`\`\`

## Why \`safeParse\`

\`parse\` throws; \`safeParse\` returns a result. The middleware wants to turn failures into a **400 response with the list of problems**, so it handles the failure itself instead of letting an exception become a 500.

## Coercion for params

Params and query values are strings. Let the schema convert them:

\`\`\`ts
const idParams = z.object({ id: z.coerce.number().int().positive() })
\`\`\`

After validation \`ctx.valid.params.id\` is a number, and \`"abc"\` never reaches your code.`],
    questions: [
      { id: 'safe-parse', type: 'single', prompt: 'Why does validate() use safeParse instead of parse?', options: ['It is faster', 'It lets the middleware turn failures into a 400 itself', 'parse is deprecated', 'safeParse also coerces'], answer: 1 },
      { id: 'where-stored', type: 'open', prompt: 'Where does the validated value live, and what type does a handler see?', answer: 'On ctx.valid[source], typed from the schema.' },
    ],
  },
  {
    slug: 'response-caching',
    title: 'Caching responses without serving stale data',
    summary: 'A research note on cache keys, TTLs and invalidation: when a cached response is worth the risk.',
    tags: ['caching', 'performance'],
    level: 'advanced',
    minutes: 8,
    kind: 'research',
    changeNotes: [null],
    sources: [{ url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Caching', title: 'MDN: HTTP caching' }],
    bodies: [`Caching a response is easy. Knowing **when it is wrong** is the hard part. This note collects the questions to ask before adding a cache to the router.

## What makes a good key

The key must contain everything that changes the response, and nothing else:

| Part | In the key? | Note |
| --- | --- | --- |
| Method and path | Always | Only cache \`GET\` and \`HEAD\` |
| Query string | Yes, sorted | \`?a=1&b=2\` and \`?b=2&a=1\` are the same request |
| \`Accept-Language\` | If you localise | Otherwise one user's language leaks to another |
| \`Authorization\` | Never cache | Or key by user id, which defeats sharing |

## Three ways to expire

1. **TTL**: simple and predictable. Wrong for up to the TTL after the data changes.
2. **Explicit invalidation**: delete the key when you write. Correct, but you must find every key that depends on the write.
3. **Stale while revalidate**: serve the old value and refresh in the background. Fast, and acceptable when slightly old data is fine.

\`\`\`ts
const cache = new Map<string, { value: Response; expires: number }>()

export function cached(ttlMs: number): Middleware {
  return async (ctx, next) => {
    const key = ctx.method + ' ' + ctx.url.pathname + sortedQuery(ctx.url)
    const hit = cache.get(key)
    if (hit && hit.expires > Date.now()) return void (ctx.response = hit.value.clone())
    await next()
    if (ctx.status === 200) cache.set(key, { value: ctx.response.clone(), expires: Date.now() + ttlMs })
  }
}
\`\`\`

## The question to ask first

> What is the worst thing that happens if a user sees data that is 60 seconds old?

If the answer is "nothing", use a TTL. If it is "they see another user's data", do not cache at all.`],
    questions: [
      { id: 'never-cache', type: 'multi', prompt: 'Which requests should not be served from a shared cache?', options: ['GET /posts?page=2', 'GET /me with an Authorization header', 'POST /posts', 'GET /health'], answer: [1, 2], explanation: 'Per-user and mutating requests must not be shared.' },
      { id: 'best-expiry', type: 'single', prompt: 'Which expiry strategy serves the old value while refreshing in the background?', options: ['TTL', 'Explicit invalidation', 'Stale while revalidate', 'Write-through'], answer: 2 },
    ],
  },
  {
    slug: 'testing-handlers',
    title: 'Testing handlers without a server',
    summary: 'Call the pipeline as a plain function: no ports, no network, tests that run in milliseconds.',
    tags: ['testing', 'basics'],
    level: 'beginner',
    minutes: 4,
    kind: 'project',
    changeNotes: [null],
    bodies: [`Because the router is a function from \`Request\` to \`Response\`, you can test it without starting a server.

\`\`\`ts
import { test, expect } from 'bun:test'
import { app } from '../src/app'

test('GET /users/42 returns the user', async () => {
  const res = await app.fetch(new Request('http://test/users/42'))
  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ id: 42, name: 'Ada' })
})
\`\`\`

## Why this is fast

There is no socket, no port to pick, and no process to start and stop. A hundred tests like this one run in a few milliseconds.

## What to cover

- The happy path of each route.
- One validation failure per schema.
- A route that does not exist (expect 404).
- An error thrown by a handler (expect the 500 body, not a stack trace).`],
    questions: [
      { id: 'no-server', type: 'single', prompt: 'Why can the tests call app.fetch directly?', options: ['Bun starts a hidden server', 'The app is a function from Request to Response', 'It uses a mock socket', 'Tests run in the browser'], answer: 1 },
      { id: 'cover', type: 'multi', prompt: 'Which cases does the lesson say to cover?', options: ['A 404', 'A validation failure', 'A stack trace in the response', 'The happy path'], answer: [0, 1, 3] },
    ],
  },
]
