<script setup lang="ts">
import { Lightbulb, Sparkles } from '@lucide/vue'
import type { AnswerResult, QuizQuestion } from './QuizRunner.vue'

const props = defineProps<{ project: string; lesson: string; latest: boolean }>()
const base = computed(() => `/api/app/lesson/${props.project}/${props.lesson}`)

interface QuizData { version: number; ai: boolean; questions: QuizQuestion[] }
const { data, error, status, refresh } = await useApiFetch<QuizData>(() => `${base.value}/quiz`, { server: false, lazy: true })

const answerFn = (q: QuizQuestion, answer: unknown, selfGrade?: string) =>
  api<AnswerResult>(`${base.value}/quiz/answer`, { method: 'POST', body: { questionId: q.id, answer, selfGrade } })

// ---- practice questions: graded and shown, never stored ---------------------------------------
type PracticeQuestion = QuizQuestion & { practiceId: string }
const practice = ref<PracticeQuestion[]>([])
const generating = ref(false)
async function generate() {
  generating.value = true
  try {
    practice.value = (await api<{ questions: PracticeQuestion[] }>(`${base.value}/quiz/practice`, { method: 'POST' })).questions
  } catch (e) {
    toast.error('Could not generate questions', { description: aiErrorMessage(e) })
  } finally {
    generating.value = false
  }
}
const practiceFn = (q: QuizQuestion, answer: unknown, selfGrade?: string) =>
  api<AnswerResult>(`${base.value}/quiz/practice-answer`, { method: 'POST', body: { practiceId: (q as PracticeQuestion).practiceId, answer, selfGrade } })
</script>

<template>
  <div class="flex flex-col gap-6">
    <ElfSkeleton v-if="status === 'pending' && !data" class="h-40 w-full" />
    <ElfAlert v-else-if="error" variant="destructive">
      <ElfAlertTitle>Could not load the quiz</ElfAlertTitle>
      <ElfAlertDescription><ElfButton size="sm" variant="outline" class="mt-2" @click="refresh()">Try again</ElfButton></ElfAlertDescription>
    </ElfAlert>

    <template v-else-if="data">
      <p v-if="!latest" class="text-sm text-muted-foreground">The quiz always uses the questions from the latest version of the lesson.</p>

      <QuizRunner v-if="data.questions.length" :questions="data.questions" :answer-fn="answerFn" />
      <ElfEmpty v-else>
        <ElfEmptyHeader>
          <ElfEmptyMedia variant="icon"><Lightbulb /></ElfEmptyMedia>
          <ElfEmptyTitle>This lesson has no quiz</ElfEmptyTitle>
          <ElfEmptyDescription>You can ask the AI for practice questions below.</ElfEmptyDescription>
        </ElfEmptyHeader>
      </ElfEmpty>

      <section class="flex max-w-2xl flex-col gap-3 border-t pt-6" aria-labelledby="practice-h">
        <h2 id="practice-h" class="text-lg font-semibold">Extra practice</h2>
        <AiNotice v-if="!data.ai" />
        <template v-else-if="!practice.length">
          <p class="text-sm text-muted-foreground">3 new questions about this lesson. Practice only: they are not added to your review schedule.</p>
          <ElfButton variant="outline" class="min-h-11 self-start" :loading="generating" @click="generate"><Sparkles />Give me new questions</ElfButton>
        </template>
        <template v-else>
          <p class="text-sm text-muted-foreground">Practice questions are not saved and do not affect your review schedule.</p>
          <QuizRunner :questions="practice" :answer-fn="practiceFn">
            <template #done>
              <ElfButton variant="outline" class="min-h-11 self-start" :loading="generating" @click="generate"><Sparkles />Generate new questions</ElfButton>
            </template>
          </QuizRunner>
        </template>
      </section>
    </template>
  </div>
</template>
