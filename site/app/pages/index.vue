<script setup lang="ts">
import { ArrowRight, CalendarClock, Check, Flame, Play, RotateCcw } from '@lucide/vue'

useHead({ title: 'Today · edo' })

interface Item {
  project: { slug: string; title: string }
  lesson: { slug: string; title: string; summary: string; minutes: number; level: string; kind: string; tags: string[]; version: number }
  status: 'unread' | 'reading' | 'done'
  scroll: number
  openFeedback: number
}
interface Today {
  goalMinutes: number
  inProgress: Item[]
  unread: Item[]
  updated: Item[]
  totals: { lessons: number; done: number }
}
interface Stats {
  goalMinutes: number
  readMinutes: number
  reviewMinutes: number
  reviewsToday: number
  lessonsFinishedToday: number
  streak: { current: number; best: number; activeToday: boolean }
  week: { date: string; active: boolean; reviews: number; finished: boolean }[]
}

const { data, error, status } = await useApiFetch<Today>('/api/app/today')
// The learner's own calendar day decides what "today" means, so the browser sends its time zone (fetched after mount).
const { data: stats, execute: loadStats } = await useApiFetch<Stats>(
  () => `/api/app/today/stats?tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}`,
  { server: false, lazy: true, immediate: false },
)
onMounted(() => { void loadStats() })

const { summary: review, refresh: refreshReview } = useReviewSummary()
onMounted(refreshReview)
// One minute per question, only for the cards a session will actually show.
const reviewDue = computed(() => Math.min(review.value?.due ?? 0, review.value?.perSession ?? 20))
const goal = computed(() => data.value?.goalMinutes ?? 60)

const queue = computed(() => {
  let sum = reviewDue.value
  return [...(data.value?.inProgress ?? []), ...(data.value?.unread ?? [])].map((i) => {
    sum += i.lesson.minutes
    return { ...i, total: sum, beyondGoal: sum - i.lesson.minutes >= goal.value }
  })
})
const hero = computed(() => data.value?.inProgress[0] ?? data.value?.unread[0] ?? null)
const resuming = computed(() => !!data.value?.inProgress[0])
// The hero is shown on its own; the rest of the queue follows.
const rest = computed(() => queue.value.filter((i) => !hero.value || i.lesson.slug !== hero.value.lesson.slug || i.project.slug !== hero.value.project.slug))
const left = (i: Item) => minutesLeft(i.lesson.minutes, i.scroll)

const today = new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' })
const href = (i: Item) => `/projects/${i.project.slug}/${i.lesson.slug}`
const minutesToday = computed(() => (stats.value ? stats.value.readMinutes + stats.value.reviewMinutes : 0))
const weekday = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'narrow' })
</script>

<template>
  <div class="mx-auto flex max-w-5xl flex-col gap-7 md:gap-8 2xl:max-w-[88rem]">
    <PageHeader :eyebrow="today" title="Today" />

    <template v-if="status === 'pending'">
      <div class="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_16rem]" aria-busy="true">
        <div class="flex flex-col gap-6">
          <ElfSkeleton class="h-56 w-full rounded-2xl" />
          <ElfSkeleton class="h-14 w-full rounded-xl" />
          <div class="flex flex-col"><LessonRowSkeleton v-for="i in 3" :key="i" /></div>
        </div>
        <ElfSkeleton class="hidden h-64 w-full rounded-xl lg:block" />
      </div>
    </template>
    <ElfAlert v-else-if="error" variant="destructive">
      <ElfAlertTitle>Could not load</ElfAlertTitle>
      <ElfAlertDescription>Something went wrong while loading your lessons. Refresh the page.</ElfAlertDescription>
    </ElfAlert>

    <template v-else-if="data">
      <PushHelp
        v-if="data.totals.lessons === 0"
        title="No lessons yet"
        description="When your coding agent writes a lesson into .edo/, edo push uploads it here."
      />

      <div v-else class="grid grid-cols-1 gap-x-12 gap-y-7 md:gap-y-8 lg:grid-cols-[minmax(0,1fr)_16rem] 2xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_17rem] 2xl:gap-x-14">
        <!-- On very wide screens the page is three independent columns (do now / queue / your day), so a short queue never
             leaves a hole above "Updated". Below that the two wrappers dissolve (display: contents) and the sections flow as one list. -->
        <div class="max-2xl:contents 2xl:col-start-1 2xl:row-start-1 2xl:flex 2xl:flex-col 2xl:gap-8">
        <!-- Continue: the one thing to do next. -->
        <section v-if="hero" aria-labelledby="hero-h" class="order-1 lg:col-start-1">
          <ElfCard class="relative gap-0 py-0 transition-colors hover:border-primary/50">
            <div class="flex flex-col gap-4 p-5 md:gap-5 md:p-7">
              <p class="text-xs font-medium uppercase tracking-wide text-muted-foreground">{{ resuming ? 'Continue reading' : 'Start next' }} · {{ hero.project.title }}</p>
              <div class="flex flex-col gap-2">
                <h2 id="hero-h" class="text-balance text-2xl font-semibold leading-tight md:text-[1.75rem]">
                  <NuxtLink :to="href(hero)" class="rounded-sm after:absolute after:inset-0">{{ hero.lesson.title }}</NuxtLink>
                </h2>
                <p class="line-clamp-3 max-w-prose text-pretty text-muted-foreground md:text-base">{{ hero.lesson.summary }}</p>
                <p class="truncate text-sm text-muted-foreground">{{ [`${hero.lesson.minutes} min`, LEVEL_LABEL[hero.lesson.level] ?? hero.lesson.level, KIND_LABEL[hero.lesson.kind] ?? hero.lesson.kind, ...hero.lesson.tags.slice(0, 3)].join(' · ') }}</p>
              </div>
              <div v-if="resuming" class="flex flex-col gap-1.5">
                <ElfProgress :model-value="Math.round(hero.scroll * 100)" size="sm" :label="`${hero.lesson.title} progress`" />
                <p class="text-sm text-muted-foreground"><span class="tabular-nums">{{ Math.round(hero.scroll * 100) }}%</span> read · about {{ left(hero) }} min left</p>
              </div>
              <ElfButton as-child size="lg" class="relative z-10 min-h-12 w-full sm:w-auto sm:self-start sm:px-8">
                <NuxtLink :to="href(hero)"><Play />{{ resuming ? 'Continue reading' : 'Start reading' }}</NuxtLink>
              </ElfButton>
            </div>
          </ElfCard>
        </section>
        <section v-else class="order-1 flex flex-col items-start gap-2 lg:col-start-1">
          <h2 class="text-lg font-semibold">All lessons read</h2>
          <p class="text-sm text-muted-foreground">Ask your agent for new lessons, or revisit a finished one from Projects.</p>
          <ElfButton as-child variant="outline" class="min-h-11"><NuxtLink to="/projects">Open projects</NuxtLink></ElfButton>
        </section>

        <!-- Review -->
        <section aria-labelledby="review-h" class="order-3 lg:col-start-1">
          <div v-if="reviewDue" class="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-2xl bg-muted/60 px-4 py-3 md:px-5">
            <div class="flex min-w-0 items-center gap-3">
              <RotateCcw class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div>
                <h2 id="review-h" class="text-sm font-semibold md:text-base">{{ reviewDue }} {{ reviewDue === 1 ? 'question' : 'questions' }} to review</h2>
                <p class="text-xs text-muted-foreground md:text-sm">About {{ reviewDue }} min · counts toward your goal</p>
              </div>
            </div>
            <ElfButton as-child :variant="hero ? 'secondary' : 'default'" class="min-h-11 w-full sm:w-auto"><NuxtLink to="/review">Start review<ArrowRight /></NuxtLink></ElfButton>
          </div>
          <p v-else class="flex items-center gap-2 text-sm text-muted-foreground">
            <CalendarClock class="size-4 shrink-0" />
            <span id="review-h">No review due<template v-if="review?.nextDueAt"> · next question {{ formatDateTime(review.nextDueAt) }}</template>.</span>
          </p>
        </section>

        </div>

        <div class="max-2xl:contents 2xl:col-start-2 2xl:row-start-1 2xl:flex 2xl:flex-col 2xl:gap-8">
        <section v-if="rest.length" aria-labelledby="queue-h" class="order-3 flex flex-col gap-1 lg:col-start-1">
          <h2 id="queue-h" class="text-lg font-semibold">Up next</h2>
          <ul class="stagger flex flex-col">
            <LessonRow
              v-for="i in rest"
              :key="i.project.slug + i.lesson.slug"
              :to="href(i)"
              :title="i.lesson.title"
              :summary="i.lesson.summary"
              :minutes="i.lesson.minutes"
              :level="i.lesson.level"
              :kind="i.lesson.kind"
              :tags="i.lesson.tags"
              :version="i.lesson.version"
              :status="i.status"
              :scroll="i.scroll"
              :open-feedback="i.openFeedback"
              :project="i.project.title"
              :total="i.total"
              :dim="i.beyondGoal"
            />
          </ul>
        </section>
        <p v-else-if="!hero" class="order-3 text-sm text-muted-foreground lg:col-start-1">Nothing left to read. Ask your agent for new lessons.</p>

        <section v-if="data.updated.length" aria-labelledby="upd-h" class="order-3 flex flex-col gap-1 lg:col-start-1">
          <div>
            <h2 id="upd-h" class="text-lg font-semibold">Updated</h2>
            <p class="text-sm text-muted-foreground">Lessons you finished have a new version.</p>
          </div>
          <ul class="flex flex-col">
            <LessonRow
              v-for="i in data.updated"
              :key="i.project.slug + i.lesson.slug"
              :to="href(i)"
              :title="i.lesson.title"
              :summary="i.lesson.summary"
              :minutes="i.lesson.minutes"
              :version="i.lesson.version"
              :status="i.status"
              :project="i.project.title"
              updated
            />
          </ul>
        </section>
        </div>

        <!-- Goal and streak: a strip under the lesson on phones and tablets (hence `order`), a quiet column on large screens. -->
        <section aria-label="Your day" class="order-2 lg:sticky lg:top-20 lg:col-start-2 lg:row-start-1 lg:row-span-4 lg:self-start lg:border-l lg:pl-8 2xl:col-start-3 2xl:row-span-1">
          <div v-if="!stats" class="flex items-center gap-5 lg:flex-col lg:items-start">
            <ElfSkeleton class="size-20 shrink-0 rounded-full lg:size-24" />
            <div class="flex w-full flex-1 flex-col gap-2.5"><ElfSkeleton class="h-5 w-3/4" /><ElfSkeleton class="h-4 w-1/2" /><ElfSkeleton class="h-5 w-full" /></div>
          </div>
          <div v-else class="flex items-center gap-5 sm:gap-7 lg:flex-col lg:items-start lg:gap-6">
            <ProgressRing class="max-lg:hidden" :value="minutesToday" :max="stats.goalMinutes" :size="96" :stroke="8" label="Minutes studied today">
              <span class="text-3xl font-bold tabular-nums">{{ minutesToday }}</span>
              <span class="mt-1 text-xs text-muted-foreground">of {{ stats.goalMinutes }} min</span>
            </ProgressRing>
            <ProgressRing class="lg:hidden" :value="minutesToday" :max="stats.goalMinutes" :size="72" :stroke="7" label="Minutes studied today">
              <span class="text-xl font-bold tabular-nums">{{ minutesToday }}</span>
              <span class="mt-0.5 text-[10px] text-muted-foreground">of {{ stats.goalMinutes }}</span>
            </ProgressRing>
            <div class="flex min-w-0 flex-1 flex-col gap-3">
              <div>
                <p class="flex items-center gap-1.5 text-sm font-semibold">
                  <Check v-if="minutesToday >= stats.goalMinutes" class="size-4 text-success-text" />Daily goal
                </p>
                <p class="text-sm text-muted-foreground">{{ stats.readMinutes }} min read · {{ stats.reviewsToday }} reviewed</p>
              </div>
              <div>
                <p class="flex flex-wrap items-center gap-x-1.5 text-sm font-semibold" :class="stats.streak.current ? 'text-warning-text' : 'text-muted-foreground'">
                  <Flame class="size-4" />{{ stats.streak.current }}-day streak
                </p>
                <p v-if="stats.streak.current && !stats.streak.activeToday" class="text-xs text-muted-foreground">Do one thing today to keep it.</p>
                <ol class="mt-2 grid max-w-48 grid-cols-7 gap-1" aria-label="Last seven days">
                  <li v-for="d in stats.week" :key="d.date" class="flex flex-col items-center gap-1">
                    <span
                      class="size-4 rounded-full border"
                      :class="d.active ? 'border-primary bg-primary' : 'border-border bg-transparent'"
                      :title="`${d.date}: ${d.active ? 'active' : 'no activity'}`"
                    ><span class="sr-only">{{ d.date }}: {{ d.active ? 'active' : 'no activity' }}</span></span>
                    <span class="text-[10px] text-muted-foreground" aria-hidden="true">{{ weekday(d.date) }}</span>
                  </li>
                </ol>
              </div>
            </div>
          </div>
        </section>
      </div>
    </template>
  </div>
</template>
