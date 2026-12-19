<script setup lang="ts">
import { useSignupOpen } from '~/composables/useSignupOpen'
import { BookOpen, FilePen, MessageSquareWarning, RefreshCw, Upload } from '@lucide/vue'

// Public page: static text only. It must not call any data API.
definePageMeta({ layout: false })
useHead({
  title: 'Guide · edo',
  meta: [
    { name: 'description', content: 'How edo works: the loop, setting up the CLI, getting your first lesson, and what to do when something is unclear.' },
    { name: 'robots', content: 'index, follow' },
  ],
})

const user = useSupabaseUser()
const signupOpen = useSignupOpen()

const sections = [
  { id: 'what-h', label: 'What edo is for' },
  { id: 'loop-h', label: 'The loop' },
  { id: 'setup-h', label: 'Set up once' },
  { id: 'init-h', label: 'Add edo to a project' },
  { id: 'lesson-h', label: 'Get your first lesson' },
  { id: 'daily-h', label: 'Your daily hour' },
  { id: 'unclear-h', label: 'When something is unclear' },
  { id: 'know-h', label: 'Good to know' },
]
const current = ref(sections[0]!.id)
const sticky = computed(() => !user.value)

function jump(id: unknown) {
  if (typeof id !== 'string') return
  current.value = id
  const el = document.getElementById(id)
  el?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
  history.replaceState(null, '', `#${id}`)
}

onMounted(() => {
  let frame = 0
  const update = () => {
    frame = 0
    const line = window.innerHeight * 0.3
    let active = sections[0]!.id
    for (const sec of sections) {
      const el = document.getElementById(sec.id)
      if (el && el.getBoundingClientRect().top <= line) active = sec.id
    }
    current.value = active
  }
  const onScroll = () => {
    if (!frame) frame = requestAnimationFrame(update)
  }
  update()
  window.addEventListener('scroll', onScroll, { passive: true })
  onBeforeUnmount(() => {
    window.removeEventListener('scroll', onScroll)
    if (frame) cancelAnimationFrame(frame)
  })
})

const install = 'bun add -g @xouyi/edo\nedo --version'
const login = 'edo login'
const init = 'edo init --agents claude,codex,antigravity'
const push = 'edo validate\nedo push'
const research = 'mkdir learn-raft && cd learn-raft\nedo init --agents claude\nclaude'
const startAgent = 'claude        # or: codex, or open the folder in Antigravity'
// What the reader types to the agent. Each one matches the trigger phrases of a skill in skills/*/SKILL.md.
const sayLesson = "I didn't understand how the login works in this project. Make a lesson about it."
const sayPush = 'Push the lesson.'
const sayResearch = 'Research Raft from scratch and make lessons.'
const sayBacklog = 'Process the backlog.'
const sayFeedback = 'Process the feedback.'
const says = [
  { say: '"I didn\'t understand X, make a lesson"', tr: '"bunu anlamadım, ders hazırla"', skill: 'edo-lesson', does: 'Writes one lesson with a quiz about something in your code.' },
  { say: '"Research X from scratch and make lessons"', tr: '"araştır ve ders hazırla"', skill: 'edo-research', does: 'Reads sources on the web and writes a short series of lessons.' },
  { say: '"Process the backlog"', tr: '"backlog\'u işle"', skill: 'edo-backlog', does: 'Turns the notes it collected while you worked into lessons.' },
  { say: '"Process the feedback"', tr: '"geri bildirimleri işle"', skill: 'edo-revise', does: 'Rewrites the parts you marked on this site and uploads the new version.' },
]

const loop = [
  { icon: FilePen, title: 'The agent writes a lesson', text: 'Into .edo/lessons/ in your project.' },
  { icon: Upload, title: 'You push it', text: 'edo push uploads it to this site.' },
  { icon: BookOpen, title: 'You read it here', text: 'Videos, quiz, review, tutor.' },
  { icon: MessageSquareWarning, title: 'You mark what is unclear', text: '“I didn\'t get this” on any passage.' },
  { icon: RefreshCw, title: 'The agent rewrites it', text: 'edo pull, revise, edo push. The lesson shows “Updated”.' },
]
</script>

<template>
  <NuxtLayout :name="user ? 'default' : 'public'">
    <div class="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-14 xl:grid-cols-[14rem_minmax(0,42rem)] xl:justify-center">
      <!-- Phones and tablets: a compact jump control. -->
      <div class="-mx-4 mb-8 border-b px-4 py-2 lg:hidden" :class="sticky ? 'sticky top-14 z-20 bg-background/90 backdrop-blur' : ''">
        <label class="flex items-center gap-3 text-sm text-muted-foreground">
          <span class="shrink-0">Jump to</span>
          <select
            :value="current"
            class="h-11 min-w-0 flex-1 rounded-md border bg-card px-3 text-base text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            @change="jump(($event.target as HTMLSelectElement).value)"
          >
            <option v-for="(sec, i) in sections" :key="sec.id" :value="sec.id">{{ i + 1 }}. {{ sec.label }}</option>
          </select>
        </label>
      </div>

      <!-- Wide screens: a table of contents that stays in view. -->
      <aside class="hidden lg:block">
        <nav class="sticky flex flex-col gap-1" :class="sticky ? 'top-24' : 'top-6'" aria-label="On this page">
          <p class="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">On this page</p>
          <a
            v-for="(sec, i) in sections"
            :key="sec.id"
            :href="`#${sec.id}`"
            class="flex min-h-9 items-center gap-2 rounded-md border-l-2 px-3 pointer-coarse:min-h-11 text-sm transition-colors hover:text-foreground"
            :class="current === sec.id ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground'"
            :aria-current="current === sec.id ? 'location' : undefined"
            @click.prevent="jump(sec.id)"
          >
            <span class="w-4 text-xs tabular-nums opacity-70">{{ i + 1 }}</span>{{ sec.label }}
          </a>
        </nav>
      </aside>

    <article class="lp-guide flex w-full min-w-0 flex-col gap-14 [&_code]:break-words [&_h2]:scroll-mt-36 lg:[&_h2]:scroll-mt-24">
      <header class="flex flex-col gap-3">
        <h1 class="text-3xl font-semibold tracking-tight md:text-4xl">How edo works</h1>
        <p class="text-lg leading-relaxed text-muted-foreground">A five-minute read. Do the steps in order the first time; after that you only need the daily part.</p>
      </header>

      <section class="flex flex-col gap-4" aria-labelledby="what-h">
        <h2 id="what-h" class="text-2xl font-semibold tracking-tight">1. What edo is for</h2>
        <p>
          When you build with an AI coding agent, things get done that you only half understand. You approve them anyway, and the gap grows.
          edo closes it. Your agent writes short lessons about your own code, you read them here, and the parts you don't get go back to the agent to be rewritten.
        </p>
        <p>You spend about an hour a day on this site: reading, watching the linked videos, answering quizzes and reviewing what you learned.</p>
      </section>

      <section class="flex flex-col gap-4" aria-labelledby="loop-h">
        <h2 id="loop-h" class="text-2xl font-semibold tracking-tight">2. The loop</h2>
        <ElfTimeline aria-label="The edo loop" class="lp-timeline">
          <ElfTimelineItem v-for="(s, i) in loop" :key="s.title">
            <ElfTimelineMarker><component :is="s.icon" /></ElfTimelineMarker>
            <ElfTimelineConnector />
            <ElfTimelineContent>
              <ElfTimelineTitle>{{ i + 1 }}. {{ s.title }}</ElfTimelineTitle>
              <p class="text-muted-foreground">{{ s.text }}</p>
            </ElfTimelineContent>
          </ElfTimelineItem>
        </ElfTimeline>
        <p class="text-sm text-muted-foreground">Then you read the new version, and the loop starts again.</p>
      </section>

      <section class="flex flex-col gap-4" aria-labelledby="setup-h">
        <h2 id="setup-h" class="text-2xl font-semibold tracking-tight">3. Set up once</h2>
        <p>Do this on the computer where you code.</p>
        <ol class="lp-steps">
          <li>
            Install the CLI from npm. It needs <a href="https://bun.sh" target="_blank" rel="noopener" class="underline">Bun</a>; to try it without installing, use <code>bunx @xouyi/edo</code> in place of <code>edo</code>.
            <ElfCodeBlock :code="install" lang="bash" filename="terminal" header wrap class="mt-3 w-full" />
          </li>
          <li>
            Open <NuxtLink to="/settings" class="text-primary underline underline-offset-4">Settings</NuxtLink> on this site and create an API key. Copy it right away. You can't see it again.
          </li>
          <li>
            Connect the CLI. It asks for this site's address and the key:
            <ElfCodeBlock :code="login" lang="bash" filename="terminal" header wrap class="mt-3 w-full" />
          </li>
        </ol>
      </section>

      <section class="flex flex-col gap-4" aria-labelledby="init-h">
        <h2 id="init-h" class="text-2xl font-semibold tracking-tight">4. Add edo to a project</h2>
        <p>Go to the project's folder and run this. Pick the agents you use:</p>
        <ElfCodeBlock :code="init" lang="bash" filename="terminal" header wrap class="w-full" />
        <p>This adds three things:</p>
        <ul class="lp-list">
          <li>A <code>.edo/</code> folder. Your lessons will live in <code>.edo/lessons/</code>.</li>
          <li>The lesson-writing skills, in the folder your agent reads skills from.</li>
          <li>A short block in <code>CLAUDE.md</code> or <code>AGENTS.md</code> that tells the agent edo is here.</li>
        </ul>
        <p class="text-sm text-muted-foreground">It is safe to run again. <code>edo update</code> refreshes the skills after you update the CLI.</p>
      </section>

      <section class="flex flex-col gap-4" aria-labelledby="lesson-h">
        <h2 id="lesson-h" class="text-2xl font-semibold tracking-tight">5. Get your first lesson</h2>
        <p>From here on you don't run edo yourself. You talk to your agent, and it does the work.</p>
        <ol class="lp-steps">
          <li>
            Start your agent in the project folder. If it was already open, close it and start it again so it sees the new skills.
            <ElfCodeBlock :code="startAgent" lang="bash" filename="terminal" header wrap class="mt-3 w-full" />
          </li>
          <li>
            Type this to the agent. Replace “how the login works” with the thing you didn't understand:
            <ElfCodeBlock :code="sayLesson" lang="text" filename="say to your agent" header wrap class="mt-3 w-full" />
            <p class="mt-3 text-sm text-muted-foreground">
              The agent picks the skill <code>edo-lesson</code> by itself. In Claude Code you can also call it by name: <code>/edo-lesson how the login works</code>.
            </p>
          </li>
          <li>
            Wait a minute or two. The agent writes the lesson and its quiz into <code>.edo/lessons/</code>, checks them, and tells you it is ready.
          </li>
          <li>
            Publish it. Lessons are uploaded only when you ask:
            <ElfCodeBlock :code="sayPush" lang="text" filename="say to your agent" header wrap class="mt-3 w-full" />
            <p class="mt-3 text-sm text-muted-foreground">Or run it yourself:</p>
            <ElfCodeBlock :code="push" lang="bash" filename="terminal" header wrap class="mt-3 w-full" />
          </li>
          <li>
            Open <NuxtLink to="/" class="text-primary underline underline-offset-4">Today</NuxtLink> on this site. The lesson is there.
          </li>
        </ol>

        <h3 class="mt-4 text-lg font-semibold">Everything you can say</h3>
        <p>Four sentences cover all of edo. English or Turkish both work, in your own words.</p>
        <div class="overflow-x-auto rounded-lg border">
          <table class="w-full text-left text-sm">
            <thead class="bg-muted/50 text-muted-foreground">
              <tr><th class="px-4 py-2.5 font-medium">You say</th><th class="px-4 py-2.5 font-medium">The agent</th><th class="px-4 py-2.5 font-medium max-sm:hidden">Skill</th></tr>
            </thead>
            <tbody>
              <tr v-for="r in says" :key="r.skill" class="border-t align-top">
                <td class="px-4 py-3">{{ r.say }}<br><span class="text-muted-foreground">{{ r.tr }}</span></td>
                <td class="px-4 py-3">{{ r.does }}<code class="mt-1 block w-fit sm:hidden">{{ r.skill }}</code></td>
                <td class="px-4 py-3 whitespace-nowrap max-sm:hidden"><code>{{ r.skill }}</code></td>
              </tr>
            </tbody>
          </table>
        </div>

        <h3 class="mt-4 text-lg font-semibold">Learn a topic that is not in your code</h3>
        <p>Make an empty folder for the topic, set up edo in it, and start the agent there:</p>
        <ElfCodeBlock :code="research" lang="bash" filename="terminal" header wrap class="w-full" />
        <p>Then say what you want to learn. The agent reads sources on the web and writes a short series of lessons. Publish them the same way.</p>
        <ElfCodeBlock :code="sayResearch" lang="text" filename="say to your agent" header wrap class="w-full" />

        <h3 class="mt-4 text-lg font-semibold">Lessons from your normal work</h3>
        <p>
          You don't have to ask every time. While you work, the agent notes things worth a lesson in <code>.edo/backlog.md</code>, without interrupting you.
          When you have time, say:
        </p>
        <ElfCodeBlock :code="sayBacklog" lang="text" filename="say to your agent" header wrap class="w-full" />
      </section>

      <section class="flex flex-col gap-4" aria-labelledby="daily-h">
        <h2 id="daily-h" class="text-2xl font-semibold tracking-tight">6. Your daily hour</h2>
        <p>
          <strong>Today</strong> is where you start. It lists what to read, in order, with minutes for each and a bar toward your daily goal.
          Anything due for review is at the top.
        </p>
        <ul class="lp-list">
          <li><strong>Read.</strong> Open a lesson. The site remembers where you stopped.</li>
          <li><strong>Watch and play.</strong> Videos sit next to the text; tap one to play it. Interactive pages open full screen.</li>
          <li><strong>Mark as done.</strong> Press it at the bottom when you finish. That starts the review schedule for the lesson's questions.</li>
          <li><strong>Quiz.</strong> Open the Quiz tab and answer. Open questions are graded for you by the AI if it is set up, otherwise you grade yourself.</li>
          <li><strong>Review.</strong> The Review page brings questions back: after 1 day, then 3 days, then further apart each time you get one right. A wrong answer sends it back to tomorrow.</li>
        </ul>
        <p class="text-sm text-muted-foreground">Questions come back on a schedule because that's what makes them stick. Skipping a day just means more to do the next day.</p>
      </section>

      <section class="flex flex-col gap-4" aria-labelledby="unclear-h">
        <h2 id="unclear-h" class="text-2xl font-semibold tracking-tight">7. When something is unclear</h2>
        <p>Select the text you didn't get. A small bar appears with these choices:</p>
        <ul class="lp-list">
          <li><strong>I didn't get this</strong>: flags the passage.</li>
          <li><strong>Add a note</strong>: say what is missing in your own words.</li>
          <li><strong>Explain more</strong>: asks for more detail on it.</li>
          <li><strong>Ask about this</strong>: sends the passage to the tutor.</li>
        </ul>
        <p>
          For a quick answer, use the <strong>Ask</strong> tab. The tutor is Claude: it answers from the lesson and your other lessons, and can search the web or find videos (they are checked with YouTube first; tap <strong>Suggest for this lesson</strong> on one to ask your agent to add it). It helps you now, but it doesn't change the lesson.
        </p>
        <p>To fix the lesson itself, go back to your agent in the project and say:</p>
        <ElfCodeBlock :code="sayFeedback" lang="text" filename="say to your agent" header wrap class="w-full" />
        <p>It downloads what you marked, rewrites those parts and uploads the new version. You don't run anything.</p>
        <p>
          The lesson then appears as <strong>Updated</strong> on Today. Read the new version and press “I read the update”. Older versions stay available in the version menu.
        </p>
      </section>

      <section class="flex flex-col gap-4" aria-labelledby="know-h">
        <h2 id="know-h" class="text-2xl font-semibold tracking-tight">8. Good to know</h2>
        <ul class="lp-list">
          <li>Your lessons live in your project folder, and that folder is the source of truth. This site never edits them. It only adds your progress, notes and answers.</li>
          <li v-if="signupOpen">The site is private. Each account sees only its own lessons.</li>
          <li v-else>The site is private. Only your account can sign in, and there is no sign-up.</li>
          <li>The CLI refuses to upload a lesson that looks like it contains a secret, such as an API key or a password.</li>
          <li>The tutor, AI grading and practice questions use your own Claude API credit.</li>
        </ul>
        <div class="mt-2">
          <ElfButton as-child class="min-h-11">
            <NuxtLink :to="user ? '/' : '/login'">{{ user ? 'Go to Today' : 'Sign in' }}</NuxtLink>
          </ElfButton>
        </div>
      </section>
    </article>
    </div>
  </NuxtLayout>
</template>
