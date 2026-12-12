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
  <div class="flex flex-col gap-6">
    <PageHeader :eyebrow="today" title="Today" />

    <template v-if="status === 'pending'">
      <div class="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]" aria-busy="true">
        <ElfSkeleton class="h-44 w-full rounded-xl" />
        <ElfSkeleton class="h-44 w-full rounded-xl" />
      </div>
      <ElfSkeleton class="h-20 w-full rounded-xl" />
      <div class="grid grid-cols-1 gap-3 md:grid-cols-2"><LessonRowSkeleton v-for="i in 4" :key="i" /></div>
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

      <template v-else>
        <!-- Tablets and up: Continue is the wide primary card, the goal and streak card sits beside it. -->
        <div class="stagger grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <!-- Continue -->
          <ElfCard v-if="hero" class="relative flex flex-col justify-between transition-colors hover:border-primary/50">
            <ElfCardContent class="flex h-full flex-col gap-3 py-5 md:gap-4 md:py-6">
              <p class="text-xs font-medium uppercase tracking-wide text-muted-foreground">{{ resuming ? 'Continue reading' : 'Start next' }} · {{ hero.project.title }}</p>
              <h2 class="text-balance text-xl font-semibold leading-snug md:text-2xl">
                <NuxtLink :to="href(hero)" class="after:absolute after:inset-0">{{ hero.lesson.title }}</NuxtLink>
              </h2>
              <p class="line-clamp-2 text-sm text-muted-foreground md:line-clamp-3 md:max-w-prose md:text-base">{{ hero.lesson.summary }}</p>
              <div class="hidden flex-wrap items-center gap-1.5 md:flex">
                <ElfBadge variant="outline">{{ hero.lesson.minutes }} min</ElfBadge>
                <ElfBadge variant="secondary">{{ LEVEL_LABEL[hero.lesson.level] ?? hero.lesson.level }}</ElfBadge>
                <ElfBadge variant="secondary">{{ KIND_LABEL[hero.lesson.kind] ?? hero.lesson.kind }}</ElfBadge>
                <ElfBadge v-for="t in hero.lesson.tags.slice(0, 3)" :key="t" variant="outline">{{ t }}</ElfBadge>
              </div>
              <div class="mt-auto flex flex-col gap-3 pt-2">
                <div v-if="resuming" class="flex flex-col gap-1.5">
                  <ElfProgress :model-value="Math.round(hero.scroll * 100)" :label="`${hero.lesson.title} progress`" />
                  <p class="text-sm text-muted-foreground">{{ Math.round(hero.scroll * 100) }}% read · about {{ left(hero) }} min left</p>
                </div>
                <p v-else class="text-sm text-muted-foreground">{{ hero.lesson.minutes }} min read</p>
                <ElfButton as-child size="lg" class="relative z-10 min-h-12 w-full sm:w-auto sm:self-start">
                  <NuxtLink :to="href(hero)"><Play />{{ resuming ? 'Continue' : 'Start reading' }}</NuxtLink>
                </ElfButton>
              </div>
            </ElfCardContent>
          </ElfCard>
          <ElfCard v-else>
            <ElfCardContent class="flex h-full flex-col justify-center gap-2 py-5">
              <h2 class="text-lg font-semibold">All lessons read</h2>
              <p class="text-sm text-muted-foreground">Ask your agent for new lessons, or revisit a finished one from Projects.</p>
              <ElfButton as-child variant="outline" class="min-h-11 self-start"><NuxtLink to="/projects">Open projects</NuxtLink></ElfButton>
            </ElfCardContent>
          </ElfCard>

          <!-- Daily goal and streak. The skeleton has the same height, so nothing moves when the numbers arrive. -->
          <!-- A container query, not a viewport one: beside Continue the card is narrow and stacks the ring above the numbers. -->
          <ElfCard class="@container">
            <ElfCardContent class="flex h-full min-h-44 flex-col items-center justify-center gap-4 py-5 @[20rem]:flex-row @[20rem]:gap-5">
              <template v-if="!stats">
                <ElfSkeleton class="size-28 shrink-0 rounded-full" />
                <div class="flex w-full flex-1 flex-col gap-3"><ElfSkeleton class="h-5 w-3/4" /><ElfSkeleton class="h-4 w-1/2" /><ElfSkeleton class="h-8 w-full" /></div>
              </template>
              <template v-else>
                <ProgressRing :value="minutesToday" :max="stats.goalMinutes" label="Minutes studied today">
                  <span class="text-3xl font-bold tabular-nums">{{ minutesToday }}</span>
                  <span class="mt-1 text-xs text-muted-foreground">of {{ stats.goalMinutes }} min</span>
                </ProgressRing>
                <div class="flex w-full min-w-0 flex-1 flex-col gap-3 text-center @[20rem]:text-left">
                  <div>
                    <p class="flex items-center justify-center gap-1.5 font-semibold @[20rem]:justify-start">
                      <Check v-if="minutesToday >= stats.goalMinutes" class="size-4 text-success-text" />Daily goal
                    </p>
                    <p class="text-sm text-muted-foreground">{{ stats.readMinutes }} min read · {{ stats.reviewsToday }} reviewed</p>
                  </div>
                  <div>
                    <p class="flex flex-wrap items-center justify-center gap-x-1.5 text-sm font-semibold @[20rem]:justify-start" :class="stats.streak.current ? 'text-warning-text' : 'text-muted-foreground'">
                      <Flame class="size-4" />{{ stats.streak.current }}-day streak
                      <span v-if="stats.streak.current && !stats.streak.activeToday" class="text-xs font-normal text-muted-foreground">· do one thing today to keep it</span>
                    </p>
                    <ol class="mx-auto mt-2 grid max-w-56 grid-cols-7 gap-1 @[20rem]:mx-0" aria-label="Last seven days">
                      <li v-for="d in stats.week" :key="d.date" class="flex flex-col items-center gap-1">
                        <span
                          class="size-5 rounded-full border"
                          :class="d.active ? 'border-primary bg-primary' : 'border-border bg-transparent'"
                          :title="`${d.date}: ${d.active ? 'active' : 'no activity'}`"
                        ><span class="sr-only">{{ d.date }}: {{ d.active ? 'active' : 'no activity' }}</span></span>
                        <span class="text-[10px] text-muted-foreground" aria-hidden="true">{{ weekday(d.date) }}</span>
                      </li>
                    </ol>
                  </div>
                </div>
              </template>
            </ElfCardContent>
          </ElfCard>
        </div>

        <!-- Review -->
        <section aria-labelledby="review-h">
          <ElfCard v-if="reviewDue" class="relative border-primary/40">
            <ElfCardContent class="flex flex-wrap items-center justify-between gap-3 py-4">
              <div class="flex min-w-0 items-center gap-3">
                <span class="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary"><RotateCcw class="size-5" /></span>
                <div>
                  <h2 id="review-h" class="font-semibold">Review: {{ reviewDue }} {{ reviewDue === 1 ? 'question' : 'questions' }} due</h2>
                  <p class="text-sm text-muted-foreground">About {{ reviewDue }} min · counts toward your daily goal</p>
                </div>
              </div>
              <ElfButton as-child :variant="resuming || hero ? 'secondary' : 'default'" size="lg" class="min-h-12 w-full sm:w-auto"><NuxtLink to="/review">Start review<ArrowRight /></NuxtLink></ElfButton>
            </ElfCardContent>
          </ElfCard>
          <p v-else class="flex items-center gap-2 text-sm text-muted-foreground">
            <CalendarClock class="size-4" />
            <span id="review-h">No review due<template v-if="review?.nextDueAt"> · next question {{ formatDateTime(review.nextDueAt) }}</template>.</span>
          </p>
        </section>

        <section v-if="rest.length" aria-labelledby="queue-h" class="flex flex-col gap-3">
          <h2 id="queue-h" class="text-lg font-semibold">Up next</h2>
          <div class="stagger grid grid-cols-1 gap-3 md:grid-cols-2">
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
          </div>
        </section>
        <p v-else-if="!hero" class="text-sm text-muted-foreground">Nothing left to read. Ask your agent for new lessons.</p>

        <section v-if="data.updated.length" aria-labelledby="upd-h" class="flex flex-col gap-3">
          <div>
            <h2 id="upd-h" class="text-lg font-semibold">Updated</h2>
            <p class="text-sm text-muted-foreground">These lessons you finished have a new version.</p>
          </div>
          <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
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
          </div>
        </section>
      </template>
    </template>
  </div>
</template>
