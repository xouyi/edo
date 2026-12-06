<script setup lang="ts">
import { CalendarClock, PartyPopper } from '@lucide/vue'
import type { AnswerResult, QuizQuestion } from '~/components/QuizRunner.vue'

useHead({ title: 'Tekrar · edo' })

interface Item { cardId: string; project: { slug: string; title: string }; lesson: { slug: string; title: string }; question: QuizQuestion }

const { data, error, status, refresh } = await useApiFetch<{ items: Item[] }>('/api/app/review/queue')
const { summary, refresh: refreshSummary } = useReviewSummary()
onMounted(refreshSummary)

// QuizRunner works with plain questions; the card id doubles as the question id here.
const questions = computed<QuizQuestion[]>(() => (data.value?.items ?? []).map((i) => ({ ...i.question, id: i.cardId })))
const itemOf = (id: string) => data.value?.items.find((i) => i.cardId === id)

const answerFn = (q: QuizQuestion, answer: unknown, selfGrade?: string) =>
  api<AnswerResult>('/api/app/review/answer', { method: 'POST', body: { cardId: q.id, answer, selfGrade } })

async function more() {
  await refresh()
  await refreshSummary()
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <header>
      <h1 class="text-2xl font-bold">Tekrar</h1>
      <p class="text-sm text-muted-foreground">Bitirdiğin derslerden zamanı gelen sorular, en eskisi önce.</p>
    </header>

    <ElfSkeleton v-if="status === 'pending'" class="h-40 w-full" />
    <ElfAlert v-else-if="error" variant="destructive">
      <ElfAlertTitle>Yüklenemedi</ElfAlertTitle>
      <ElfAlertDescription>Tekrar soruları getirilirken bir hata oluştu. Sayfayı yenile.</ElfAlertDescription>
    </ElfAlert>

    <ElfEmpty v-else-if="!questions.length">
      <ElfEmptyHeader>
        <ElfEmptyMedia variant="icon"><PartyPopper /></ElfEmptyMedia>
        <ElfEmptyTitle>Şu an tekrar edilecek soru yok</ElfEmptyTitle>
        <ElfEmptyDescription>
          <template v-if="summary?.nextDueAt"><CalendarClock class="mr-1 inline size-4" />Sıradaki soru: {{ formatDateTime(summary.nextDueAt) }}</template>
          <template v-else>Bir dersi bitirdiğinde sorularının tekrarı ertesi gün buraya gelir.</template>
        </ElfEmptyDescription>
      </ElfEmptyHeader>
      <ElfButton as-child variant="outline"><NuxtLink to="/">Bugün sayfasına dön</NuxtLink></ElfButton>
    </ElfEmpty>

    <QuizRunner v-else :questions="questions" :answer-fn="answerFn" @finished="refreshSummary">
      <template #meta="{ q }">
        <NuxtLink v-if="itemOf(q.id)" :to="`/projects/${itemOf(q.id)!.project.slug}/${itemOf(q.id)!.lesson.slug}`" class="min-w-0 truncate text-primary underline underline-offset-4">
          {{ itemOf(q.id)!.lesson.title }}
        </NuxtLink>
      </template>
      <template #done>
        <div class="flex flex-wrap gap-2">
          <ElfButton v-if="(summary?.due ?? 0) > 0" @click="more">Sonraki oturum ({{ summary?.due }} soru kaldı)</ElfButton>
          <ElfButton as-child variant="outline"><NuxtLink to="/">Bugün sayfasına dön</NuxtLink></ElfButton>
        </div>
      </template>
    </QuizRunner>
  </div>
</template>
