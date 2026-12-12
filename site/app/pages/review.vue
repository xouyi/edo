<script setup lang="ts">
import { CalendarClock, PartyPopper, RotateCcw } from '@lucide/vue'
import type { AnswerResult, QuizQuestion } from '~/components/QuizRunner.vue'

useHead({ title: 'Review · edo' })

interface Item { cardId: string; project: { slug: string; title: string }; lesson: { slug: string; title: string }; question: QuizQuestion }

const { data, error, status, refresh } = await useApiFetch<{ items: Item[] }>('/api/app/review/queue')
const { summary, refresh: refreshSummary } = useReviewSummary()
const { chrome, reset: resetChrome } = useChrome()
onMounted(() => {
  void refreshSummary()
  // A focused flow: the bottom navigation steps aside, the back arrow returns to Today.
  chrome.value = { ...chrome.value, immersive: true, back: '/', title: 'Review', sub: '' }
})
onBeforeUnmount(resetChrome)

// QuizRunner works with plain questions; the card id doubles as the question id here.
const questions = computed<QuizQuestion[]>(() => (data.value?.items ?? []).map((i) => ({ ...i.question, id: i.cardId })))
const itemOf = (id: string) => data.value?.items.find((i) => i.cardId === id)

const answerFn = (q: QuizQuestion, answer: unknown, selfGrade?: string) =>
  api<AnswerResult>('/api/app/review/answer', { method: 'POST', body: { cardId: q.id, answer, selfGrade } })

const finishedOnce = ref(false)
async function onFinished() {
  finishedOnce.value = true
  await refreshSummary()
}
async function more() {
  finishedOnce.value = false
  await refresh()
  await refreshSummary()
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader v-if="status === 'pending' || error || !questions.length" title="Review" description="Questions from lessons you finished that are due now, oldest first." />

    <div v-if="status === 'pending'" class="mx-auto flex w-full max-w-2xl flex-col gap-4" aria-busy="true">
      <ElfSkeleton class="h-2 w-full" />
      <ElfSkeleton class="h-16 w-full" />
      <ElfSkeleton v-for="i in 4" :key="i" class="h-14 w-full" />
    </div>
    <ElfAlert v-else-if="error" variant="destructive">
      <ElfAlertTitle>Could not load</ElfAlertTitle>
      <ElfAlertDescription>Something went wrong while loading your review questions. Refresh the page.</ElfAlertDescription>
    </ElfAlert>

    <ElfEmpty v-else-if="!questions.length">
      <ElfEmptyHeader>
        <ElfEmptyMedia variant="icon"><PartyPopper /></ElfEmptyMedia>
        <ElfEmptyTitle>Nothing to review right now</ElfEmptyTitle>
        <ElfEmptyDescription>
          <template v-if="summary?.nextDueAt"><CalendarClock class="mr-1 inline size-4" />Next question: {{ formatDateTime(summary.nextDueAt) }}</template>
          <template v-else>When you finish a lesson, its questions come back here the next day.</template>
        </ElfEmptyDescription>
      </ElfEmptyHeader>
      <ElfButton as-child variant="outline" class="min-h-11"><NuxtLink to="/">Back to Today</NuxtLink></ElfButton>
    </ElfEmpty>

    <QuizRunner v-else focus :questions="questions" :answer-fn="answerFn" @finished="onFinished">
      <template #meta="{ q }">
        <NuxtLink v-if="itemOf(q.id)" :to="`/projects/${itemOf(q.id)!.project.slug}/${itemOf(q.id)!.lesson.slug}`" class="-my-3 inline-flex min-h-11 items-center text-primary underline underline-offset-4">
          {{ itemOf(q.id)!.lesson.title }}
        </NuxtLink>
      </template>
      <template #done="{ missed }">
        <section v-if="missed.length" aria-labelledby="repeat-h" class="flex flex-col gap-2">
          <h3 id="repeat-h" class="flex items-center gap-2 text-sm font-semibold"><RotateCcw class="size-4" />To repeat ({{ missed.length }})</h3>
          <ul class="flex flex-col">
            <li v-for="m in missed" :key="m.id" class="border-b py-3 text-sm last:border-b-0">
              <p class="font-medium leading-snug">{{ m.prompt }}</p>
              <NuxtLink v-if="itemOf(m.id)" :to="`/projects/${itemOf(m.id)!.project.slug}/${itemOf(m.id)!.lesson.slug}`" class="mt-1 inline-flex min-h-11 items-center text-primary underline underline-offset-4">{{ itemOf(m.id)!.lesson.title }}</NuxtLink>
            </li>
          </ul>
          <p class="text-xs text-muted-foreground">These come back tomorrow.</p>
        </section>
        <p v-else class="text-sm text-muted-foreground">Everything right. Those questions come back later, a little further apart.</p>

        <p v-if="finishedOnce && summary?.nextDueAt" class="flex items-center gap-2 text-sm text-muted-foreground"><CalendarClock class="size-4" />Next question due {{ formatDateTime(summary.nextDueAt) }}</p>
        <div class="mt-2 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <ElfButton v-if="(summary?.due ?? 0) > 0" size="lg" class="min-h-12" @click="more">Next session ({{ summary?.due }} left)</ElfButton>
          <ElfButton as-child size="lg" :variant="(summary?.due ?? 0) > 0 ? 'outline' : 'default'" class="min-h-12"><NuxtLink to="/">Back to Today</NuxtLink></ElfButton>
        </div>
      </template>
    </QuizRunner>
  </div>
</template>
