<script setup lang="ts">
import type { LessonFrontmatter } from '@edo/format'
import { Check, Clock, ExternalLink, History, Lightbulb, MessageSquarePlus, NotebookPen, RefreshCw, CircleHelp } from '@lucide/vue'

interface FeedbackRow { id: string; version: number; kind: string; quote: string | null; comment: string | null; createdAt: string }
interface LessonData {
  project: { slug: string; title: string }
  lesson: { slug: string; latestVersion: number }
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
if (error.value?.statusCode === 404) throw createError({ statusCode: 404, statusMessage: 'Ders bulunamadı', fatal: true })
useHead({ title: computed(() => `${data.value?.version.frontmatter.title ?? 'Ders'} · edo`) })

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

// ---- versions -------------------------------------------------------------
function pickVersion(v: unknown) {
  const n = Number(v)
  void router.push({ query: n === latest.value ? {} : { v: String(n) } })
}

// ---- progress + scroll ----------------------------------------------------
const bar = ref(0)
let lastSent = 0
let timer: ReturnType<typeof setTimeout> | undefined

function ratio() {
  const el = document.documentElement
  const max = el.scrollHeight - window.innerHeight
  return max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0
}

function sendProgress(body: Record<string, unknown>, keepalive = false) {
  return $fetch(`/api/app/lesson/${projectSlug}/${lessonSlug}/progress`, { method: 'POST', body: { version: viewed.value, ...body }, keepalive })
}

function onScroll() {
  bar.value = ratio() * 100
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

onMounted(() => {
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

const finishing = ref(false)
async function finish() {
  finishing.value = true
  try {
    const r = await api<{ status: 'done'; lastVersionRead: number }>(`/api/app/lesson/${projectSlug}/${lessonSlug}/progress`, { method: 'POST', body: { version: viewed.value, status: 'done' } })
    progress.value = { ...progress.value, status: r.status, lastVersionRead: r.lastVersionRead }
    toast.success('Ders bitti', { description: fm.value.title })
  } catch (e) {
    toast.error('Kaydedilemedi', { description: errorMessage(e) })
  } finally {
    finishing.value = false
  }
}

// ---- feedback -------------------------------------------------------------
const article = ref<HTMLElement | null>(null)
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
    toast.success('Geri bildirim kaydedildi')
    dialogOpen.value = false
    sel.clear()
  } catch (e) {
    toast.error('Kaydedilemedi', { description: errorMessage(e) })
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
async function openPage(p: { file: string; title: string }) {
  page.value = p
  pageDoc.value = ''
  pageOpen.value = true
  pageBusy.value = true
  try {
    const html = await api<string>(`/api/app/page/${projectSlug}/${lessonSlug}/${viewed.value}/${p.file}`, { responseType: 'text' })
    pageDoc.value = `<meta http-equiv="Content-Security-Policy" content="${PAGE_CSP}">${html}`
  } catch (e) {
    pageOpen.value = false
    toast.error('Sayfa açılamadı', { description: errorMessage(e) })
  } finally {
    pageBusy.value = false
  }
}
const pageDoc = ref('')
const pageBusy = ref(false)
// Same restrictions the server sends as headers, repeated as a meta tag because the document is delivered as srcdoc.
const PAGE_CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'"
const tab = ref('oku')
</script>

<template>
  <div v-if="data" class="flex flex-col gap-5">
    <ElfProgress
      :model-value="bar"
      size="sm"
      label="Okuma ilerlemesi"
      class="fixed inset-x-0 top-0 z-50 rounded-none"
    />

    <ElfBreadcrumb>
      <ElfBreadcrumbList>
        <ElfBreadcrumbItem><ElfBreadcrumbLink as-child><NuxtLink to="/projects">Projeler</NuxtLink></ElfBreadcrumbLink></ElfBreadcrumbItem>
        <ElfBreadcrumbSeparator />
        <ElfBreadcrumbItem><ElfBreadcrumbLink as-child><NuxtLink :to="`/projects/${projectSlug}`">{{ data.project.title }}</NuxtLink></ElfBreadcrumbLink></ElfBreadcrumbItem>
      </ElfBreadcrumbList>
    </ElfBreadcrumb>

    <header class="flex flex-col gap-3">
      <h1 class="max-w-[28ch] text-balance text-2xl font-bold leading-tight sm:text-3xl">{{ fm.title }}</h1>
      <p class="max-w-[68ch] text-muted-foreground">{{ fm.summary }}</p>
      <div class="flex flex-wrap items-center gap-1.5">
        <ElfBadge variant="outline"><Clock class="size-3" />{{ fm.minutes }} dk</ElfBadge>
        <ElfBadge variant="secondary">{{ LEVEL_LABEL[fm.level] }}</ElfBadge>
        <ElfBadge variant="secondary">{{ KIND_LABEL[fm.kind] }}</ElfBadge>
        <ElfBadge v-for="t in fm.tags" :key="t" variant="outline">{{ t }}</ElfBadge>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <div class="flex items-center gap-2">
          <History class="size-4 text-muted-foreground" />
          <ElfSelect :model-value="String(viewed)" @update:model-value="pickVersion">
            <ElfSelectTrigger size="sm" aria-label="Sürüm" class="w-auto min-w-40">
              <ElfSelectValue />
            </ElfSelectTrigger>
            <ElfSelectContent>
              <ElfSelectItem v-for="v in data.versions" :key="v.number" :value="String(v.number)">
                v{{ v.number }} · {{ formatDate(v.createdAt) }}<template v-if="v.number === latest"> · en son</template>
              </ElfSelectItem>
            </ElfSelectContent>
          </ElfSelect>
        </div>
        <ElfButton variant="outline" size="sm" @click="openGeneral"><MessageSquarePlus />Geri bildirim</ElfButton>
      </div>
    </header>

    <ElfAlert v-if="!isLatest">
      <ElfAlertTitle>Eski sürümü okuyorsun (v{{ viewed }})</ElfAlertTitle>
      <ElfAlertDescription>
        <p v-if="data.version.changeNote">Bu sürümün notu: {{ data.version.changeNote }}</p>
        <ElfButton size="sm" class="mt-2" @click="pickVersion(latest)">En son sürüme git (v{{ latest }})</ElfButton>
      </ElfAlertDescription>
    </ElfAlert>
    <ElfAlert v-else-if="hasUpdate" variant="info">
      <ElfAlertTitle><RefreshCw class="mr-1 inline size-4" />Güncellendi</ElfAlertTitle>
      <ElfAlertDescription>
        Bu dersi v{{ progress.lastVersionRead }} olarak bitirmiştin; şimdi v{{ latest }} var.
        <template v-if="latestNote">Değişiklik: {{ latestNote }}</template>
      </ElfAlertDescription>
    </ElfAlert>

    <ElfTabs v-model="tab">
      <ElfTabsList aria-label="Ders bölümleri">
        <ElfTabsTrigger value="oku"><NotebookPen class="size-4" />Oku</ElfTabsTrigger>
        <!-- SLOT quiz-tab: the quiz agent enables this trigger and fills the content below. -->
        <ElfTabsTrigger value="quiz" data-slot="quiz-tab"><Lightbulb class="size-4" />Quiz</ElfTabsTrigger>
        <!-- SLOT chat-tab: the tutor agent enables this trigger and fills the content below. -->
        <ElfTabsTrigger value="sor" data-slot="chat-tab"><CircleHelp class="size-4" />Sor</ElfTabsTrigger>
      </ElfTabsList>

      <ElfTabsContent value="oku" class="pt-4">
        <div class="flex flex-col gap-8 xl:flex-row xl:items-start xl:gap-12">
          <article ref="article" class="reader min-w-0 flex-1">
            <ClientOnly>
              <ElfMarkdown :source="source" code-block />
              <template #fallback><ElfSkeleton class="h-64 w-full" /></template>
            </ClientOnly>
          </article>

          <aside v-if="fm.videos.length || fm.html.length || fm.sources.length" class="flex w-full min-w-0 flex-col gap-6 xl:sticky xl:top-4 xl:w-96 xl:shrink-0">
            <section v-if="fm.videos.length" class="flex flex-col gap-3" aria-labelledby="vid-h">
              <h2 id="vid-h" class="text-lg font-semibold">Videolar</h2>
              <YoutubeEmbed v-for="v in fm.videos" :key="v.url" v-bind="v" />
            </section>

            <section v-if="fm.html.length" class="flex flex-col gap-2" aria-labelledby="html-h">
              <h2 id="html-h" class="text-lg font-semibold">Etkileşimli sayfalar</h2>
              <ElfButton v-for="h in fm.html" :key="h.file" variant="outline" class="justify-start" @click="openPage(h)">
                <ExternalLink />{{ h.title }}
              </ElfButton>
            </section>

            <section v-if="fm.sources.length" class="flex flex-col gap-2" aria-labelledby="src-h">
              <h2 id="src-h" class="text-lg font-semibold">Kaynaklar</h2>
              <ul class="flex flex-col gap-1.5 text-sm">
                <li v-for="s in fm.sources" :key="s.url">
                  <a :href="s.url" target="_blank" rel="noopener noreferrer nofollow" class="text-primary underline underline-offset-4">{{ s.title }}</a>
                </li>
              </ul>
            </section>
          </aside>
        </div>

        <div class="mt-10 flex flex-col items-start gap-3 border-t pt-6">
          <ElfButton v-if="!finished" size="lg" :loading="finishing" @click="finish">
            <Check />{{ hasUpdate ? 'Güncellemeyi okudum' : 'Bitirdim' }}
          </ElfButton>
          <p v-else class="flex items-center gap-2 text-success-text"><Check class="size-5" />Bu dersi bitirdin (v{{ progress.lastVersionRead }}).</p>
        </div>

        <section class="mt-10 flex flex-col gap-3" aria-labelledby="fb-h">
          <h2 id="fb-h" class="text-lg font-semibold">Açık geri bildirimler</h2>
          <p v-if="!feedback.length" class="text-sm text-muted-foreground">
            Henüz yok. Metni seçip “Anlamadım” de ya da yukarıdan genel bir geri bildirim bırak.
          </p>
          <ul v-else class="flex max-w-3xl flex-col gap-2">
            <li v-for="f in feedback" :key="f.id">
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
      </ElfTabsContent>

      <ElfTabsContent value="quiz" class="pt-4">
        <!-- SLOT quiz-tab content -->
        <ElfEmpty>
          <ElfEmptyHeader>
            <ElfEmptyMedia variant="icon"><Lightbulb /></ElfEmptyMedia>
            <ElfEmptyTitle>Quiz yakında</ElfEmptyTitle>
            <ElfEmptyDescription>
              <template v-if="data.version.questionCount">Bu derste {{ data.version.questionCount }} soru var; quiz arayüzü henüz eklenmedi.</template>
              <template v-else>Bu derste quiz yok.</template>
            </ElfEmptyDescription>
          </ElfEmptyHeader>
        </ElfEmpty>
      </ElfTabsContent>

      <ElfTabsContent value="sor" class="pt-4">
        <!-- SLOT chat-tab content -->
        <ElfEmpty>
          <ElfEmptyHeader>
            <ElfEmptyMedia variant="icon"><CircleHelp /></ElfEmptyMedia>
            <ElfEmptyTitle>Sor yakında</ElfEmptyTitle>
            <ElfEmptyDescription>Ders hakkında soru sorabileceğin sohbet henüz eklenmedi.</ElfEmptyDescription>
          </ElfEmptyHeader>
        </ElfEmpty>
      </ElfTabsContent>
    </ElfTabs>

    <!-- Selection action bar: appears while text inside the article is selected. -->
    <Transition name="fade">
      <div
        v-if="sel.visible.value"
        role="toolbar"
        aria-label="Seçili metin için işlemler"
        class="pb-safe fixed inset-x-0 bottom-16 z-40 flex justify-center px-3 md:bottom-6"
        @mousedown.prevent
      >
        <div class="flex max-w-full flex-wrap justify-center gap-1.5 rounded-xl border bg-popover p-2 shadow-lg">
          <ElfButton size="sm" variant="secondary" :disabled="sending" @click="sendFeedback({ kind: 'confused', quote: sel.quote.value })">Anlamadım</ElfButton>
          <ElfButton size="sm" variant="secondary" @click="openNote">Not ekle</ElfButton>
          <ElfButton size="sm" variant="secondary" :disabled="sending" @click="sendFeedback({ kind: 'request', quote: sel.quote.value })">Daha fazla açıkla</ElfButton>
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

    <ElfSheet v-model:open="pageOpen">
      <ElfSheetContent side="bottom" size="full" class="p-0">
        <ElfSheetHeader class="px-4 pt-4">
          <ElfSheetTitle>{{ page?.title }}</ElfSheetTitle>
          <ElfSheetDescription>Etkileşimli sayfa, yalıtılmış bir çerçevede çalışır.</ElfSheetDescription>
        </ElfSheetHeader>
        <!-- No allow-same-origin: the page cannot reach this site's cookies, storage or DOM. -->
        <ElfSkeleton v-if="pageBusy" class="mx-4 h-40" />
        <iframe
          v-if="pageOpen && page && pageDoc"
          :srcdoc="pageDoc"
          :title="page.title"
          sandbox="allow-scripts"
          referrerpolicy="no-referrer"
          class="h-[calc(100svh-6rem)] w-full flex-1 border-0 bg-white"
        />
      </ElfSheetContent>
    </ElfSheet>
  </div>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.15s;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
