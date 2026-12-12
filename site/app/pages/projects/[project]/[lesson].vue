<script setup lang="ts">
import type { LessonFrontmatter } from '@edo/format'
import { Clock, ExternalLink, History, Lightbulb, MessageSquarePlus, PanelRightClose, RefreshCw, CircleHelp, X } from '@lucide/vue'

interface FeedbackRow { id: string; version: number; kind: string; quote: string | null; comment: string | null; createdAt: string }
interface LessonData {
  project: { slug: string; title: string }
  lesson: { slug: string; latestVersion: number }
  next: { slug: string; title: string; minutes: number } | null
  version: { number: number; createdAt: string; changeNote: string | null; frontmatter: LessonFrontmatter; body: string; files: string[]; questionCount: number }
  versions: { number: number; createdAt: string; changeNote: string | null }[]
  progress: { status: 'unread' | 'reading' | 'done'; lastVersionRead: number | null; scroll: number }
  feedback: FeedbackRow[]
}

const route = useRoute()
const router = useRouter()
const projectSlug = route.params.project as string
const lessonSlug = route.params.lesson as string

const wanted = computed(() => {
  const n = Number(route.query.v)
  return Number.isInteger(n) && n > 0 ? n : undefined
})
const { data, error, refresh } = await useApiFetch<LessonData>(
  () => `/api/app/lesson/${projectSlug}/${lessonSlug}${wanted.value ? `?version=${wanted.value}` : ''}`,
)
if (error.value?.statusCode === 404) throw createError({ statusCode: 404, statusMessage: 'Lesson not found', fatal: true })
useHead({ title: computed(() => `${data.value?.version.frontmatter.title ?? 'Lesson'} · edo`) })

const fm = computed(() => data.value!.version.frontmatter)
const viewed = computed(() => data.value!.version.number)
const latest = computed(() => data.value!.lesson.latestVersion)
const isLatest = computed(() => viewed.value === latest.value)
const source = computed(() => rewriteAssetLinks(data.value!.version.body, `/api/app/asset/${projectSlug}/${lessonSlug}/${viewed.value}`))
const progress = ref({ ...data.value!.progress })
const feedback = ref<FeedbackRow[]>([...data.value!.feedback])
watch(data, (d) => {
  if (!d) return
  progress.value = { ...d.progress }
  feedback.value = [...d.feedback]
})
const hasUpdate = computed(() => progress.value.status === 'done' && progress.value.lastVersionRead !== null && progress.value.lastVersionRead < latest.value)
const finished = computed(() => progress.value.status === 'done' && !hasUpdate.value)
const latestNote = computed(() => data.value!.versions.find((v) => v.number === latest.value)?.changeNote)
const hasMedia = computed(() => fm.value.videos.length > 0 || fm.value.html.length > 0 || fm.value.sources.length > 0)
const questionCount = computed(() => data.value!.version.questionCount)
const nextHref = computed(() => (data.value!.next ? `/projects/${projectSlug}/${data.value!.next.slug}` : null))

// ---- layout mode: phone (sheet from the bottom bar), tablet (tabs), desktop (panel beside the text) -------------
const mode = useViewport()
const { chrome, reset: resetChrome } = useChrome()
const { prefs, style: readerCssVars } = useReaderPrefs()

// ---- versions -------------------------------------------------------------
function pickVersion(v: unknown) {
  const n = Number(v)
  void router.push({ query: n === latest.value ? {} : { v: String(n) } })
}

// ---- progress + scroll ----------------------------------------------------
const article = ref<HTMLElement | null>(null)
const bar = ref(0) // reading progress through the lesson text, 0..100
let lastSent = 0
let timer: ReturnType<typeof setTimeout> | undefined

/** How far down the whole page the reader is: this is what is saved and restored. */
function ratio() {
  const el = document.documentElement
  const max = el.scrollHeight - window.innerHeight
  return max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0
}
/** How much of the lesson text has passed the "reading line" at 80% of the screen height. */
function textRatio() {
  const el = article.value
  if (!el) return 0
  const r = el.getBoundingClientRect()
  return r.height > 0 ? Math.min(1, Math.max(0, (window.innerHeight * 0.8 - r.top) / r.height)) : 0
}

function sendProgress(body: Record<string, unknown>, keepalive = false) {
  return $fetch(`/api/app/lesson/${projectSlug}/${lessonSlug}/progress`, { method: 'POST', body: { version: viewed.value, ...body }, keepalive })
}

function onScroll() {
  bar.value = textRatio() * 100
  if (bar.value >= 97) chrome.value.hidden = false
  if (!isLatest.value || Date.now() - lastSent < 1500) return
  clearTimeout(timer)
  timer = setTimeout(saveScroll, 400)
}
function saveScroll() {
  if (!isLatest.value) return
  lastSent = Date.now()
  void sendProgress({ scroll: ratio() }).catch(() => {})
}
function onHide() {
  if (document.visibilityState === 'hidden' && isLatest.value) void sendProgress({ scroll: ratio() }, true).catch(() => {})
}

async function restoreScroll(target: number) {
  // The markdown renders lazily; wait until the page is tall enough.
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 50)))
    const max = document.documentElement.scrollHeight - window.innerHeight
    if (max > 200) {
      window.scrollTo({ top: target * max })
      return
    }
  }
}

async function startReading() {
  if (!isLatest.value) return
  if (progress.value.status === 'unread') {
    try {
      await sendProgress({ status: 'reading' })
      progress.value = { ...progress.value, status: 'reading', lastVersionRead: viewed.value }
    } catch { /* offline: reading still works */ }
  }
  if (progress.value.status === 'reading' && progress.value.scroll > 0.01) void restoreScroll(progress.value.scroll)
}

const timeLeft = computed(() => timeLeftLabel(fm.value.minutes, bar.value / 100))
watchEffect(() => {
  if (!chrome.value.reader) return
  chrome.value.sub = `${timeLeft.value} · ${Math.round(bar.value)}%`
})

onMounted(() => {
  chrome.value = { ...chrome.value, immersive: true, reader: true, back: `/projects/${projectSlug}`, title: fm.value.title, sub: '' }
  window.addEventListener('scroll', onScroll, { passive: true })
  document.addEventListener('visibilitychange', onHide)
  window.addEventListener('pagehide', onHide)
  onScroll()
  void startReading()
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  document.removeEventListener('visibilitychange', onHide)
  window.removeEventListener('pagehide', onHide)
  clearTimeout(timer)
  if (isLatest.value && progress.value.status === 'reading') void sendProgress({ scroll: ratio() }, true).catch(() => {})
})
watch(viewed, () => {
  window.scrollTo({ top: 0 })
  void startReading()
})
// Changing the text size reflows the page: keep the reader at the same place in the text.
watch(() => [prefs.value.size, prefs.value.width], async () => {
  const r = ratio()
  await nextTick()
  const max = document.documentElement.scrollHeight - window.innerHeight
  if (max > 0) window.scrollTo({ top: r * max })
  onScroll()
})

const finishing = ref(false)
async function finish() {
  finishing.value = true
  try {
    const r = await api<{ status: 'done'; lastVersionRead: number }>(`/api/app/lesson/${projectSlug}/${lessonSlug}/progress`, { method: 'POST', body: { version: viewed.value, status: 'done' } })
    progress.value = { ...progress.value, status: r.status, lastVersionRead: r.lastVersionRead }
    toast.success('Lesson done', { description: questionCount.value ? 'Its questions come back in Review tomorrow.' : fm.value.title })
  } catch (e) {
    toast.error('Could not save', { description: errorMessage(e) })
  } finally {
    finishing.value = false
  }
}

// ---- feedback -------------------------------------------------------------
const sel = useSelectionQuote(article)
const dialogOpen = ref(false)
const dialogQuote = ref('')
const dialogKind = ref<'note' | 'request' | 'confused'>('note')
const sending = ref(false)

async function sendFeedback(payload: { kind: 'note' | 'request' | 'confused'; quote?: string; comment?: string }) {
  sending.value = true
  try {
    const row = await api<FeedbackRow>(`/api/app/lesson/${projectSlug}/${lessonSlug}/feedback`, {
      method: 'POST',
      body: { version: viewed.value, kind: payload.kind, quote: payload.quote || undefined, comment: payload.comment?.trim() || undefined },
    })
    feedback.value.unshift(row)
    toast.success('Feedback saved', { description: 'The agent will see it when it revises this lesson.' })
    dialogOpen.value = false
    sel.clear()
  } catch (e) {
    toast.error('Could not save', { description: errorMessage(e) })
  } finally {
    sending.value = false
  }
}
function openNote() {
  dialogQuote.value = sel.quote.value
  dialogKind.value = 'note'
  dialogOpen.value = true
}
function openGeneral() {
  dialogQuote.value = ''
  dialogKind.value = 'note'
  dialogOpen.value = true
}

// ---- interactive pages ----------------------------------------------------
const pageOpen = ref(false)
const page = ref<{ file: string; title: string } | null>(null)
// The page is fetched with the session, then handed to a sandboxed srcdoc iframe: it has an opaque origin
// (no allow-same-origin), so it cannot read this site's cookies, storage or DOM, and its CSP blocks all network access.
let pageOpener: HTMLElement | null = null
watch(pageOpen, (o) => {
  // Browsers that do not focus a button on tap (Safari) leave nothing for the dialog to return to: do it ourselves.
  if (!o) void nextTick(() => { pageOpener?.isConnected && pageOpener.focus({ preventScroll: true }); pageOpener = null })
})
async function openPage(p: { file: string; title: string }, ev?: Event) {
  pageOpener = (ev?.currentTarget as HTMLElement | null) ?? (document.activeElement as HTMLElement | null)
  page.value = p
  pageDoc.value = ''
  pageOpen.value = true
  pageBusy.value = true
  try {
    const html = await api<string>(`/api/app/page/${projectSlug}/${lessonSlug}/${viewed.value}/${p.file}`, { responseType: 'text' })
    pageDoc.value = `<meta http-equiv="Content-Security-Policy" content="${PAGE_CSP}">${html}`
  } catch (e) {
    pageOpen.value = false
    toast.error('Could not open the page', { description: errorMessage(e) })
  } finally {
    pageBusy.value = false
  }
}
const pageDoc = ref('')
const pageBusy = ref(false)
// Same restrictions the server sends as headers, repeated as a meta tag because the document is delivered as srcdoc.
const PAGE_CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'"

// ---- quiz and tutor: sheet on phones, tabs on tablets, a panel beside the text on desktop --------------------
const view = ref<'read' | 'quiz' | 'ask'>('read') // tablet
const tool = ref<'quiz' | 'ask'>('quiz') // desktop panel and phone sheet
const chatQuote = ref('')
const tabsSeen = reactive({ quiz: false, ask: false })
watch(view, (v) => { if (v !== 'read') tabsSeen[v] = true })
const panelOpen = ref(false)
const panelUsed = ref(false)
const sheetOpen = ref(false)
const sheetUsed = ref(false)
const sheet = ref<HTMLElement | null>(null)
let returnTo: HTMLElement | null = null
let savedY = 0

function openTool(which: 'quiz' | 'ask') {
  tool.value = which
  if (mode.value === 'desktop') {
    panelOpen.value = panelUsed.value = true
    chrome.value.wide = true
  } else if (mode.value === 'tablet') {
    savedY = window.scrollY
    view.value = which
    window.scrollTo({ top: 0 })
  } else {
    returnTo = document.activeElement as HTMLElement | null
    sheetOpen.value = sheetUsed.value = true
    void nextTick(() => sheet.value?.querySelector<HTMLElement>('[data-sheet-close]')?.focus())
  }
}
function closeTool() {
  if (mode.value === 'desktop') {
    panelOpen.value = false
    chrome.value.wide = false
  } else if (mode.value === 'tablet') {
    view.value = 'read'
    void nextTick(() => window.scrollTo({ top: savedY }))
  } else {
    sheetOpen.value = false
    returnTo?.focus?.()
  }
}
function toggleTool(which: 'quiz' | 'ask') {
  if (mode.value === 'desktop' && panelOpen.value && tool.value === which) closeTool()
  else openTool(which)
}
watch(view, (v) => { if (v === 'read') void nextTick(() => window.scrollTo({ top: savedY })); else savedY = savedY || window.scrollY })
function askAboutSelection() {
  chatQuote.value = sel.quote.value
  sel.clear()
  openTool('ask')
}
function onEsc(e: KeyboardEvent) {
  if (e.key === 'Escape' && sheetOpen.value) closeTool()
}
onMounted(() => window.addEventListener('keydown', onEsc))
onBeforeUnmount(() => window.removeEventListener('keydown', onEsc))
// A phone sheet makes no sense after the screen grows (rotation), and the desktop panel none after it shrinks.
watch(mode, (m) => {
  if (m !== 'phone') sheetOpen.value = false
  if (m !== 'desktop') { panelOpen.value = false; chrome.value.wide = false }
})
onBeforeUnmount(resetChrome)

const barHidden = computed(() => chrome.value.hidden || sel.visible.value || sheetOpen.value)
</script>

<template>
  <div v-if="data" class="flex items-start gap-8 xl:gap-10">
    <div class="min-w-0 flex-1">
      <ElfProgress :model-value="bar" size="sm" label="Reading progress" class="fixed inset-x-0 top-0 z-[60] h-[3px] rounded-none bg-transparent" />

      <ElfBreadcrumb class="hidden md:block">
        <ElfBreadcrumbList>
          <ElfBreadcrumbItem><ElfBreadcrumbLink as-child><NuxtLink to="/projects">Projects</NuxtLink></ElfBreadcrumbLink></ElfBreadcrumbItem>
          <ElfBreadcrumbSeparator />
          <ElfBreadcrumbItem><ElfBreadcrumbLink as-child><NuxtLink :to="`/projects/${projectSlug}`">{{ data.project.title }}</NuxtLink></ElfBreadcrumbLink></ElfBreadcrumbItem>
        </ElfBreadcrumbList>
      </ElfBreadcrumb>

      <header class="mt-1 flex flex-col gap-3 md:mt-4">
        <p class="text-sm text-muted-foreground md:hidden">{{ data.project.title }}</p>
        <h1 class="max-w-[28ch] text-balance text-[1.7rem] font-bold leading-tight sm:text-3xl">{{ fm.title }}</h1>
        <p class="max-w-[68ch] text-pretty text-muted-foreground">{{ fm.summary }}</p>
        <div class="flex flex-wrap items-center gap-1.5">
          <ElfBadge variant="outline"><Clock class="size-3" />{{ fm.minutes }} min</ElfBadge>
          <ElfBadge variant="secondary">{{ LEVEL_LABEL[fm.level] }}</ElfBadge>
          <ElfBadge variant="secondary">{{ KIND_LABEL[fm.kind] }}</ElfBadge>
          <ElfBadge v-for="t in fm.tags" :key="t" variant="outline">{{ t }}</ElfBadge>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <div class="flex items-center gap-2">
            <History class="size-4 text-muted-foreground" />
            <ElfSelect :model-value="String(viewed)" @update:model-value="pickVersion">
              <ElfSelectTrigger aria-label="Version" class="min-h-11 w-auto min-w-44">
                <ElfSelectValue />
              </ElfSelectTrigger>
              <ElfSelectContent>
                <ElfSelectItem v-for="v in data.versions" :key="v.number" :value="String(v.number)">
                  v{{ v.number }} · {{ formatDate(v.createdAt) }}<template v-if="v.number === latest"> · latest</template>
                </ElfSelectItem>
              </ElfSelectContent>
            </ElfSelect>
          </div>
          <ElfButton variant="outline" class="min-h-11" @click="openGeneral"><MessageSquarePlus />Feedback</ElfButton>
          <div class="hidden items-center gap-2 lg:ml-auto lg:flex">
            <ElfButton variant="outline" class="min-h-11" :aria-pressed="panelOpen && tool === 'quiz'" @click="toggleTool('quiz')"><Lightbulb />Quiz</ElfButton>
            <ElfButton variant="outline" class="min-h-11" :aria-pressed="panelOpen && tool === 'ask'" @click="toggleTool('ask')"><CircleHelp />Ask</ElfButton>
          </div>
        </div>
      </header>

      <ElfAlert v-if="!isLatest" class="mt-5">
        <ElfAlertTitle>You're reading an old version (v{{ viewed }})</ElfAlertTitle>
        <ElfAlertDescription>
          <p v-if="data.version.changeNote">Note for this version: {{ data.version.changeNote }}</p>
          <ElfButton size="sm" class="mt-2" @click="pickVersion(latest)">Go to the latest version (v{{ latest }})</ElfButton>
        </ElfAlertDescription>
      </ElfAlert>
      <ElfAlert v-else-if="hasUpdate" variant="info" class="mt-5">
        <ElfAlertTitle><RefreshCw class="mr-1 inline size-4" />Updated</ElfAlertTitle>
        <ElfAlertDescription>
          You finished this lesson at v{{ progress.lastVersionRead }}; v{{ latest }} is now available.
          <template v-if="latestNote">What changed: {{ latestNote }}</template>
        </ElfAlertDescription>
      </ElfAlert>

      <!-- Tablets: the existing tabs. The text stays mounted so coming back keeps your place. -->
      <ElfTabs v-model="view" class="mt-5 hidden md:block lg:hidden">
        <ElfTabsList aria-label="Lesson sections" class="w-full">
          <ElfTabsTrigger value="read" class="min-h-11 flex-1">Read</ElfTabsTrigger>
          <ElfTabsTrigger value="quiz" class="min-h-11 flex-1"><Lightbulb class="size-4" />Quiz</ElfTabsTrigger>
          <ElfTabsTrigger value="ask" class="min-h-11 flex-1"><CircleHelp class="size-4" />Ask</ElfTabsTrigger>
        </ElfTabsList>
      </ElfTabs>

      <div v-show="mode !== 'tablet' || view === 'read'" class="mt-5 md:mt-6">
        <div class="mb-4"><LessonRefresher :project="projectSlug" :lesson="lessonSlug" /></div>

        <article ref="article" class="reader mx-auto" :style="readerCssVars">
          <ClientOnly>
            <ElfMarkdown :source="source" code-block />
            <template #fallback><ElfSkeleton class="h-64 w-full" /></template>
          </ClientOnly>
        </article>

        <div class="mx-auto mt-10 max-w-[var(--reader-measure,65ch)]" :style="readerCssVars">
          <LessonFinish
            :finished="finished"
            :has-update="hasUpdate"
            :busy="finishing"
            :question-count="questionCount"
            :next="data.next"
            :project="projectSlug"
            :is-latest="isLatest"
            @finish="finish"
            @quiz="openTool('quiz')"
          />
        </div>

        <div v-if="hasMedia" class="mt-12 flex flex-col gap-8">
          <section v-if="fm.videos.length" class="flex flex-col gap-3" aria-labelledby="vid-h">
            <h2 id="vid-h" class="text-lg font-semibold">Videos</h2>
            <div class="grid gap-4 sm:grid-cols-2 xl:max-w-4xl"><YoutubeEmbed v-for="v in fm.videos" :key="v.url" v-bind="v" /></div>
          </section>

          <section v-if="fm.html.length" class="flex flex-col gap-2" aria-labelledby="html-h">
            <h2 id="html-h" class="text-lg font-semibold">Interactive pages</h2>
            <div class="flex flex-wrap gap-2">
              <ElfButton v-for="h in fm.html" :key="h.file" variant="outline" class="min-h-11 justify-start" @click="openPage(h, $event)"><ExternalLink />{{ h.title }}</ElfButton>
            </div>
          </section>

          <section v-if="fm.sources.length" class="flex flex-col gap-2" aria-labelledby="src-h">
            <h2 id="src-h" class="text-lg font-semibold">Sources</h2>
            <ul class="flex flex-col text-sm">
              <li v-for="s in fm.sources" :key="s.url">
                <a :href="s.url" target="_blank" rel="noopener noreferrer nofollow" class="inline-flex min-h-11 items-center text-primary underline underline-offset-4">{{ s.title }}</a>
              </li>
            </ul>
          </section>
        </div>

        <section class="mt-12 flex flex-col gap-3" aria-labelledby="fb-h">
          <h2 id="fb-h" class="text-lg font-semibold">Open feedback <span v-if="feedback.length" class="text-sm font-normal text-muted-foreground">({{ feedback.length }})</span></h2>
          <p v-if="!feedback.length" class="max-w-prose text-sm text-muted-foreground">
            None yet. Select text and choose “I didn't get this”, or leave general feedback above.
          </p>
          <ul v-else class="flex max-w-3xl flex-col gap-2">
            <li v-for="f in feedback" :key="f.id" class="pop-in">
              <ElfCard>
                <ElfCardContent class="flex flex-col gap-2 py-3 text-sm">
                  <div class="flex items-center gap-2">
                    <ElfBadge variant="secondary">{{ FEEDBACK_LABEL[f.kind] ?? f.kind }}</ElfBadge>
                    <span class="text-xs text-muted-foreground">v{{ f.version }} · {{ formatDateTime(f.createdAt) }}</span>
                  </div>
                  <blockquote v-if="f.quote" class="border-l-2 pl-3 text-muted-foreground">{{ f.quote }}</blockquote>
                  <p v-if="f.comment">{{ f.comment }}</p>
                </ElfCardContent>
              </ElfCard>
            </li>
          </ul>
        </section>
      </div>

      <!-- Mounted on first visit and then only hidden, so quiz progress and the chat draft survive switching tabs. -->
      <div v-if="mode === 'tablet' && tabsSeen.quiz" v-show="view === 'quiz'" class="mt-6"><LessonQuiz :project="projectSlug" :lesson="lessonSlug" :latest="isLatest" /></div>
      <div v-if="mode === 'tablet' && tabsSeen.ask" v-show="view === 'ask'" class="mt-6"><LessonChat v-model:quote="chatQuote" :project="projectSlug" :lesson="lessonSlug" /></div>
    </div>

    <!-- Desktop: quiz and tutor beside the text, with a way to collapse them. -->
    <aside
      v-if="mode === 'desktop' && panelUsed"
      v-show="panelOpen"
      aria-label="Quiz and tutor"
      class="sticky top-20 flex h-[calc(100svh-6rem)] w-[26rem] shrink-0 flex-col rounded-2xl border bg-card xl:w-[30rem]"
    >
      <div class="flex items-center justify-between gap-2 border-b px-4 py-2">
        <h2 class="text-sm font-semibold">Quiz and tutor</h2>
        <ElfButton variant="ghost" size="icon" class="size-10" aria-label="Collapse the panel" @click="closeTool"><PanelRightClose /></ElfButton>
      </div>
      <div class="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain p-4">
        <LessonPanel v-model:tab="tool" v-model:quote="chatQuote" surface="card" :project="projectSlug" :lesson="lessonSlug" :latest="isLatest" />
      </div>
    </aside>

    <!-- Phone: the same tools in a full-height sheet that keeps its state while closed. -->
    <div
      v-if="mode === 'phone' && sheetUsed"
      v-show="sheetOpen"
      ref="sheet"
      role="dialog"
      aria-modal="true"
      aria-label="Quiz and tutor"
      class="fixed inset-0 z-50 flex flex-col bg-background pt-safe"
    >
      <div class="flex h-14 shrink-0 items-center justify-between gap-2 border-b px-4">
        <h2 class="min-w-0 truncate font-semibold">{{ tool === 'quiz' ? 'Quiz' : 'Ask the tutor' }}</h2>
        <ElfButton variant="ghost" size="icon" class="size-11" aria-label="Close and go back to reading" data-sheet-close @click="closeTool"><X /></ElfButton>
      </div>
      <div class="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-4">
        <LessonPanel v-model:tab="tool" v-model:quote="chatQuote" :project="projectSlug" :lesson="lessonSlug" :latest="isLatest" />
      </div>
    </div>

    <LessonActionBar
      :finished="finished"
      :has-update="hasUpdate"
      :busy="finishing"
      :has-quiz="questionCount > 0 && isLatest"
      :hidden="barHidden"
      :next="nextHref"
      :is-latest="isLatest"
      @quiz="openTool('quiz')"
      @ask="openTool('ask')"
      @finish="finish"
      @latest="pickVersion(latest)"
    />

    <!-- Selection actions. Away from the text and from the system's own menu: bottom of the screen, or the top when the selection is low. -->
    <Transition :name="sel.placement.value === 'top' ? 'slide-down' : 'slide-up'">
      <div
        v-if="sel.visible.value"
        role="toolbar"
        aria-label="Actions for the selected text"
        class="pointer-events-none fixed inset-x-0 z-[55] flex justify-center px-3"
        :class="sel.placement.value === 'top' ? 'top-[calc(4rem+env(safe-area-inset-top))]' : 'bottom-[calc(0.75rem+env(safe-area-inset-bottom))]'"
        @mousedown.prevent
      >
        <div class="pointer-events-auto grid w-full max-w-md grid-cols-2 gap-1.5 rounded-xl border bg-popover p-2 shadow-lg sm:flex sm:w-auto sm:max-w-full sm:flex-wrap sm:justify-center">
          <ElfButton variant="secondary" class="min-h-11" :disabled="sending" @click="sendFeedback({ kind: 'confused', quote: sel.quote.value })">I didn't get this</ElfButton>
          <ElfButton variant="secondary" class="min-h-11" @click="openNote">Add a note</ElfButton>
          <ElfButton variant="secondary" class="min-h-11" :disabled="sending" @click="sendFeedback({ kind: 'request', quote: sel.quote.value })">Explain more</ElfButton>
          <ElfButton class="min-h-11" @click="askAboutSelection">Ask about this</ElfButton>
        </div>
      </div>
    </Transition>

    <FeedbackDialog
      v-model:open="dialogOpen"
      :quote="dialogQuote"
      :busy="sending"
      :initial-kind="dialogKind"
      @submit="(p) => sendFeedback({ kind: p.kind, quote: dialogQuote, comment: p.comment })"
    />
    <ReaderSettings v-model:open="chrome.settingsOpen" />

    <ElfSheet v-model:open="pageOpen">
      <ElfSheetContent side="bottom" size="full" class="flex flex-col gap-0 p-0 sm:p-0 pb-[env(safe-area-inset-bottom)] sm:pb-[env(safe-area-inset-bottom)]">
        <ElfSheetHeader class="shrink-0 gap-1 border-b px-4 pb-3 pr-14 pt-[max(1rem,env(safe-area-inset-top))]">
          <ElfSheetTitle>{{ page?.title }}</ElfSheetTitle>
          <ElfSheetDescription>This interactive page runs in an isolated frame.</ElfSheetDescription>
        </ElfSheetHeader>
        <!-- No allow-same-origin: the page cannot reach this site's cookies, storage or DOM. -->
        <ElfSkeleton v-if="pageBusy" class="m-4 h-40 shrink-0" />
        <iframe
          v-if="pageOpen && page && pageDoc"
          :srcdoc="pageDoc"
          :title="page.title"
          sandbox="allow-scripts"
          referrerpolicy="no-referrer"
          class="min-h-0 w-full flex-1 border-0 bg-white"
        />
      </ElfSheetContent>
    </ElfSheet>
  </div>
</template>
