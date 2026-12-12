<script setup lang="ts">
import type { LessonFrontmatter } from '@edo/format'
import { ChevronDown, ExternalLink, Lightbulb, List, MessageSquarePlus, PanelRightClose, RefreshCw, CircleHelp, Sparkles, X } from '@lucide/vue'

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

const article = ref<HTMLElement | null>(null)

// ---- layout mode: phone (sheet from the bottom bar), tablet (tabs), desktop (panel beside the text) -------------
const mode = useViewport()
const { chrome, reset: resetChrome } = useChrome()
const { prefs, style: readerCssVars } = useReaderPrefs()

// ---- "On this page": left of the text on wide screens (can be hidden), a popover elsewhere ---------------------------
const outline = useOutline(article)
const outlineHidden = ref(false)
const contentsOpen = ref(false)
const stripContents = ref(false)
onMounted(() => {
  try { outlineHidden.value = localStorage.getItem('edo:outline') === 'hidden' } catch { /* default: shown */ }
})
function toggleOutline() {
  outlineHidden.value = !outlineHidden.value
  try { localStorage.setItem('edo:outline', outlineHidden.value ? 'hidden' : 'shown') } catch { /* not remembered */ }
}
function goTo(id: string) { contentsOpen.value = false; outline.go(id) }

// ---- versions -------------------------------------------------------------
const versionLabel = (v: { number: number; createdAt: string }) => `v${v.number} · ${formatDate(v.createdAt)}${v.number === latest.value ? ' · latest' : ''}`
const refresher = ref<{ load: () => Promise<void> } | null>(null)
function pickVersion(v: unknown) {
  const n = Number(v)
  void router.push({ query: n === latest.value ? {} : { v: String(n) } })
}

// ---- progress + scroll ----------------------------------------------------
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
  chrome.value = { ...chrome.value, immersive: true, reader: true, wide: true, back: `/projects/${projectSlug}`, title: fm.value.title, sub: '' }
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
    pageDoc.value = `<meta http-equiv="Content-Security-Policy" content="${PAGE_CSP}">${html}<script>addEventListener('keydown',function(e){if(e.key==='Escape')parent.postMessage('edo:page-escape','*')})<\/script>`
  } catch (e) {
    pageOpen.value = false
    toast.error('Could not open the page', { description: errorMessage(e) })
  } finally {
    pageBusy.value = false
  }
}
const pageDoc = ref('')
const pageBusy = ref(false)
// Escape pressed while focus is inside the frame never reaches this document: the frame reports it and the sheet closes.
const pageFrame = ref<HTMLIFrameElement | null>(null)
function onFrameMessage(e: MessageEvent) {
  if (e.data === 'edo:page-escape' && pageFrame.value && e.source === pageFrame.value.contentWindow) pageOpen.value = false
}
onMounted(() => window.addEventListener('message', onFrameMessage))
onBeforeUnmount(() => window.removeEventListener('message', onFrameMessage))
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
const tabsAnchorEl = ref<{ $el: HTMLElement } | null>(null)
const tabsAnchor = computed(() => tabsAnchorEl.value?.$el ?? null)
let returnTo: HTMLElement | null = null
let savedY = 0

function openTool(which: 'quiz' | 'ask') {
  tool.value = which
  if (mode.value === 'desktop') {
    panelOpen.value = panelUsed.value = true
  } else if (mode.value === 'tablet') {
    savedY = window.scrollY
    view.value = which
    // Bring the tab bar to the top (not the very top of the page: in landscape the lesson header alone fills the screen).
    void nextTick(() => tabsAnchor.value?.scrollIntoView({ block: 'start' }))
  } else {
    returnTo = document.activeElement as HTMLElement | null
    sheetOpen.value = sheetUsed.value = true
    void nextTick(() => sheet.value?.querySelector<HTMLElement>('[data-sheet-close]')?.focus())
  }
}
function closeTool() {
  if (mode.value === 'desktop') {
    panelOpen.value = false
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
// A quote tapped in the chat: on phones and tablets the text is hidden behind the chat, so show it first.
function onJumpQuote(e: Event) {
  if (mode.value === 'desktop') return
  e.preventDefault()
  closeTool()
  const quote = (e as CustomEvent<string>).detail
  setTimeout(() => { if (!jumpToPassage(quote)) toast.error('That passage is not in this version of the lesson') }, 80)
}
onMounted(() => window.addEventListener('edo:jump-quote', onJumpQuote))
onBeforeUnmount(() => window.removeEventListener('edo:jump-quote', onJumpQuote))
function askAboutSelection() {
  chatQuote.value = sel.quote.value
  sel.clear()
  openTool('ask')
}
function onEsc(e: KeyboardEvent) {
  if (!sheetOpen.value || e.defaultPrevented) return
  // Something on top of the sheet (the image viewer, a dialog, a menu) takes this key; the sheet stays out of it.
  if (document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [role="menu"][data-state="open"], [data-reka-popper-content-wrapper]')) return
  if (e.key === 'Escape') return closeTool()
  // The sheet is modal: Tab cycles inside it instead of walking into the page behind.
  if (e.key !== 'Tab' || !sheet.value) return
  const items = [...sheet.value.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null && !el.closest('[inert],[hidden]'))
  const first = items[0]
  const last = items[items.length - 1]
  if (!first || !last) return
  const at = document.activeElement
  if (!sheet.value.contains(at)) { e.preventDefault(); (e.shiftKey ? last : first).focus() }
  else if (e.shiftKey && at === first) { e.preventDefault(); last.focus() }
  else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus() }
}
onMounted(() => window.addEventListener('keydown', onEsc))
onBeforeUnmount(() => window.removeEventListener('keydown', onEsc))
// A phone sheet makes no sense after the screen grows (rotation), and the desktop panel none after it shrinks.
watch(mode, (m) => {
  if (m !== 'phone') sheetOpen.value = false
  if (m !== 'desktop') panelOpen.value = false
})
onBeforeUnmount(resetChrome)

const barHidden = computed(() => chrome.value.hidden || sel.visible.value || sheetOpen.value)
</script>

<template>
  <div v-if="data" class="flex items-start justify-center gap-8 xl:gap-12">
    <ElfProgress :model-value="bar" size="sm" label="Reading progress" class="fixed inset-x-0 top-0 z-[60] h-[3px] rounded-none bg-transparent" />

    <!-- Wide screens: "On this page" left of the text. Hidden while the panel is open (the text needs the room) or by choice. -->
    <aside
      v-if="mode === 'desktop' && outline.items.value.length > 1 && !outlineHidden && !panelOpen"
      aria-label="On this page"
      class="sticky top-24 hidden max-h-[calc(100svh-8rem)] w-52 shrink-0 flex-col gap-3 overflow-y-auto overscroll-contain xl:flex 2xl:w-60"
    >
      <p class="text-xs font-medium uppercase tracking-wide text-muted-foreground">On this page</p>
      <LessonOutline :items="outline.items.value" :active="outline.active.value" @go="outline.go" />
    </aside>

    <!-- The one reader column: breadcrumb, title, text, end-of-lesson card, media and feedback share its measure. -->
    <div class="reader-col min-w-0 flex-1" :style="readerCssVars">
      <ElfBreadcrumb class="hidden md:block">
        <ElfBreadcrumbList>
          <ElfBreadcrumbItem><ElfBreadcrumbLink as-child><NuxtLink to="/projects">Projects</NuxtLink></ElfBreadcrumbLink></ElfBreadcrumbItem>
          <ElfBreadcrumbSeparator />
          <ElfBreadcrumbItem class="min-w-0"><ElfBreadcrumbLink as-child><NuxtLink :to="`/projects/${projectSlug}`" class="truncate">{{ data.project.title }}</NuxtLink></ElfBreadcrumbLink></ElfBreadcrumbItem>
        </ElfBreadcrumbList>
      </ElfBreadcrumb>

      <header class="mt-1 flex flex-col gap-3 md:mt-5">
        <p class="truncate text-sm text-muted-foreground md:hidden">{{ data.project.title }}</p>
        <h1 class="text-balance text-[1.75rem] font-bold leading-tight tracking-tight sm:text-4xl sm:leading-[1.15]">{{ fm.title }}</h1>
        <p class="text-pretty text-[1.0625rem] leading-relaxed text-muted-foreground md:text-lg">{{ fm.summary }}</p>
        <div class="mt-1 flex items-center justify-between gap-2 text-sm text-muted-foreground">
          <p class="min-w-0">
            <span class="whitespace-nowrap">{{ fm.minutes }} min read</span>
            <span aria-hidden="true"> · </span>{{ LEVEL_LABEL[fm.level] }}
            <span aria-hidden="true"> · </span>{{ KIND_LABEL[fm.kind] }}
            <template v-if="fm.tags.length"><span aria-hidden="true"> · </span>{{ fm.tags.slice(0, 5).join(', ') }}<template v-if="fm.tags.length > 5"> +{{ fm.tags.length - 5 }}</template></template>
          </p>
          <div class="-mr-2 flex shrink-0 items-center">
            <!-- Contents: a popover below the wide layout (there the outline sits beside the text). -->
            <ElfPopover v-if="outline.items.value.length > 1" v-model:open="contentsOpen">
              <ElfPopoverTrigger as-child>
                <ElfButton variant="ghost" size="sm" class="min-h-11 text-muted-foreground lg:hidden" aria-label="On this page"><List />Contents</ElfButton>
              </ElfPopoverTrigger>
              <ElfPopoverContent align="end" :collision-padding="16" class="max-h-[70svh] w-[min(22rem,calc(100vw-2rem))] overflow-y-auto">
                <LessonOutline :items="outline.items.value" :active="outline.active.value" @go="goTo" />
              </ElfPopoverContent>
            </ElfPopover>
            <ElfDropdownMenu>
              <ElfDropdownMenuTrigger as-child>
                <ElfButton variant="ghost" size="sm" class="min-h-9 gap-1 text-muted-foreground pointer-coarse:min-h-11" aria-label="Version history and more">
                  v{{ viewed }}<span v-if="!isLatest" class="text-warning-text">· old</span><ChevronDown class="size-4" />
                </ElfButton>
              </ElfDropdownMenuTrigger>
              <ElfDropdownMenuContent align="end" class="w-72">
                <ElfDropdownMenuLabel>Version history</ElfDropdownMenuLabel>
                <ElfDropdownMenuRadioGroup :model-value="String(viewed)" @update:model-value="pickVersion">
                  <ElfDropdownMenuRadioItem v-for="v in data.versions" :key="v.number" :value="String(v.number)" class="min-h-8 pointer-coarse:min-h-11">{{ versionLabel(v) }}</ElfDropdownMenuRadioItem>
                </ElfDropdownMenuRadioGroup>
                <ElfDropdownMenuSeparator />
                <ElfDropdownMenuItem class="min-h-8 pointer-coarse:min-h-11" @select="refresher?.load()"><Sparkles />Remind me what this said</ElfDropdownMenuItem>
                <ElfDropdownMenuItem class="min-h-8 pointer-coarse:min-h-11" @select="openGeneral"><MessageSquarePlus />Leave feedback</ElfDropdownMenuItem>
              </ElfDropdownMenuContent>
            </ElfDropdownMenu>
          </div>
        </div>
      </header>

      <ElfAlert v-if="!isLatest" class="mt-6">
        <ElfAlertTitle>You're reading an old version (v{{ viewed }})</ElfAlertTitle>
        <ElfAlertDescription>
          <p v-if="data.version.changeNote">Note for this version: {{ data.version.changeNote }}</p>
          <ElfButton size="sm" class="mt-2" @click="pickVersion(latest)">Go to the latest version (v{{ latest }})</ElfButton>
        </ElfAlertDescription>
      </ElfAlert>
      <ElfAlert v-else-if="hasUpdate" variant="info" class="mt-6">
        <ElfAlertTitle><RefreshCw class="mr-1 inline size-4" />Updated</ElfAlertTitle>
        <ElfAlertDescription>
          You finished this lesson at v{{ progress.lastVersionRead }}; v{{ latest }} is now available.
          <template v-if="latestNote">What changed: {{ latestNote }}</template>
        </ElfAlertDescription>
      </ElfAlert>

      <!-- Tablets: the existing tabs. The text stays mounted so coming back keeps your place. -->
      <ElfTabs ref="tabsAnchorEl" v-model="view" class="mt-6 hidden scroll-mt-16 md:block lg:hidden">
        <ElfTabsList aria-label="Lesson sections" class="w-full">
          <ElfTabsTrigger value="read" class="min-h-11 flex-1">Read</ElfTabsTrigger>
          <ElfTabsTrigger value="quiz" class="min-h-11 flex-1"><Lightbulb class="size-4" />Quiz</ElfTabsTrigger>
          <ElfTabsTrigger value="ask" class="min-h-11 flex-1"><CircleHelp class="size-4" />Ask</ElfTabsTrigger>
        </ElfTabsList>
      </ElfTabs>

      <div v-show="mode !== 'tablet' || view === 'read'" class="mt-6 border-t pt-7 md:mt-7">
        <LessonRefresher ref="refresher" :project="projectSlug" :lesson="lessonSlug" />

        <article ref="article" class="reader" data-lesson-article>
          <ClientOnly>
            <ElfMarkdown :source="source" code-block />
            <template #fallback><ElfSkeleton class="h-64 w-full" /></template>
          </ClientOnly>
        </article>

        <div class="mt-12">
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
            @feedback="openGeneral"
          />
        </div>

        <div v-if="hasMedia" class="mt-12 flex flex-col gap-10 border-t pt-8">
          <section v-if="fm.videos.length" class="flex flex-col gap-3" aria-labelledby="vid-h">
            <h2 id="vid-h" class="text-lg font-semibold">Videos</h2>
            <div class="grid gap-5"><YoutubeEmbed v-for="v in fm.videos" :key="v.url" v-bind="v" /></div>
          </section>

          <section v-if="fm.html.length" class="flex flex-col gap-2" aria-labelledby="html-h">
            <h2 id="html-h" class="text-lg font-semibold">Interactive pages</h2>
            <div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <ElfButton v-for="h in fm.html" :key="h.file" variant="outline" class="h-auto min-h-11 justify-start whitespace-normal py-2 text-left" @click="openPage(h, $event)"><ExternalLink />{{ h.title }}</ElfButton>
            </div>
          </section>

          <section v-if="fm.sources.length" class="flex flex-col gap-1" aria-labelledby="src-h">
            <h2 id="src-h" class="text-lg font-semibold">Sources</h2>
            <ul class="flex flex-col text-sm">
              <li v-for="s in fm.sources" :key="s.url">
                <a :href="s.url" target="_blank" rel="noopener noreferrer nofollow" class="inline-flex min-h-11 items-center break-words text-primary underline underline-offset-4">{{ s.title }}</a>
              </li>
            </ul>
          </section>
        </div>

        <section v-if="feedback.length" class="mt-12 flex flex-col gap-4 border-t pt-8" aria-labelledby="fb-h">
          <h2 id="fb-h" class="text-lg font-semibold">Open feedback <span class="text-sm font-normal text-muted-foreground">({{ feedback.length }})</span></h2>
          <ul class="flex flex-col gap-5">
            <li v-for="f in feedback" :key="f.id" class="pop-in flex flex-col gap-1.5 text-sm">
              <p class="text-xs text-muted-foreground"><span class="font-medium text-foreground">{{ FEEDBACK_LABEL[f.kind] ?? f.kind }}</span> · v{{ f.version }} · {{ formatDateTime(f.createdAt) }}</p>
              <blockquote v-if="f.quote" class="border-l-2 pl-3 text-muted-foreground">{{ f.quote }}</blockquote>
              <p v-if="f.comment">{{ f.comment }}</p>
            </li>
          </ul>
          <p class="text-xs text-muted-foreground">The agent reads these when it revises the lesson.</p>
        </section>
        <p v-else class="mt-8 text-sm text-muted-foreground">Select text to say what you did not get; the agent rewrites the lesson from your notes.</p>
      </div>

      <!-- Mounted on first visit and then only hidden, so quiz progress and the chat draft survive switching tabs. -->
      <div v-if="mode === 'tablet' && tabsSeen.quiz" v-show="view === 'quiz'" class="mt-6"><LessonQuiz :project="projectSlug" :lesson="lessonSlug" :latest="isLatest" /></div>
      <div v-if="mode === 'tablet' && tabsSeen.ask" v-show="view === 'ask'" class="mt-6"><LessonChat v-model:quote="chatQuote" :project="projectSlug" :lesson="lessonSlug" /></div>
    </div>

    <!-- Desktop: the tools are a quiet strip beside the text; Quiz and Ask open a panel in its place. -->
    <div v-if="mode === 'desktop' && !panelOpen" class="sticky top-24 flex w-[4.5rem] shrink-0 flex-col gap-1">
      <template v-if="outline.items.value.length > 1">
        <ElfButton variant="ghost" class="hidden h-auto flex-col gap-1 py-2.5 text-xs font-normal text-muted-foreground aria-pressed:bg-accent aria-pressed:text-foreground xl:flex" :aria-pressed="!outlineHidden" @click="toggleOutline"><List />Contents</ElfButton>
        <ElfPopover v-model:open="stripContents">
          <ElfPopoverTrigger as-child>
            <ElfButton variant="ghost" class="h-auto flex-col gap-1 py-2.5 text-xs font-normal text-muted-foreground xl:hidden" aria-label="On this page"><List />Contents</ElfButton>
          </ElfPopoverTrigger>
          <ElfPopoverContent side="left" align="start" class="max-h-[70svh] w-80 overflow-y-auto">
            <LessonOutline :items="outline.items.value" :active="outline.active.value" @go="(id) => { stripContents = false; outline.go(id) }" />
          </ElfPopoverContent>
        </ElfPopover>
      </template>
      <ElfButton v-if="questionCount > 0 && isLatest" variant="ghost" class="h-auto flex-col gap-1 py-2.5 text-xs font-normal text-muted-foreground" aria-label="Quiz" @click="openTool('quiz')"><Lightbulb />Quiz</ElfButton>
      <ElfButton variant="ghost" class="h-auto flex-col gap-1 py-2.5 text-xs font-normal text-muted-foreground" aria-label="Ask" @click="openTool('ask')"><CircleHelp />Ask</ElfButton>
    </div>
    <aside
      v-if="mode === 'desktop' && panelUsed"
      v-show="panelOpen"
      aria-label="Quiz and tutor"
      class="sticky top-20 flex h-[calc(100svh-6rem)] w-[26rem] shrink-0 flex-col rounded-2xl border bg-card xl:w-[29rem]"
    >
      <div class="flex items-center justify-between gap-2 border-b px-4 py-1.5">
        <h2 class="text-sm font-semibold">Quiz and tutor</h2>
        <ElfButton variant="ghost" size="icon" class="size-11" aria-label="Collapse the panel" @click="closeTool"><PanelRightClose /></ElfButton>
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
          ref="pageFrame"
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
