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
    toast.error('Soru üretilemedi', { description: aiErrorMessage(e) })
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
      <ElfAlertTitle>Quiz yüklenemedi</ElfAlertTitle>
      <ElfAlertDescription><ElfButton size="sm" variant="outline" class="mt-2" @click="refresh()">Tekrar dene</ElfButton></ElfAlertDescription>
    </ElfAlert>

    <template v-else-if="data">
      <p v-if="!latest" class="text-sm text-muted-foreground">Quiz her zaman dersin en son sürümünün sorularını kullanır.</p>

      <QuizRunner v-if="data.questions.length" :questions="data.questions" :answer-fn="answerFn" />
      <ElfEmpty v-else>
        <ElfEmptyHeader>
          <ElfEmptyMedia variant="icon"><Lightbulb /></ElfEmptyMedia>
          <ElfEmptyTitle>Bu derste quiz yok</ElfEmptyTitle>
          <ElfEmptyDescription>İstersen aşağıdan yapay zekâya alıştırma soruları ürettirebilirsin.</ElfEmptyDescription>
        </ElfEmptyHeader>
      </ElfEmpty>

      <section class="flex max-w-2xl flex-col gap-3 border-t pt-6" aria-labelledby="practice-h">
        <h2 id="practice-h" class="text-lg font-semibold">Ek alıştırma</h2>
        <AiNotice v-if="!data.ai" />
        <template v-else-if="!practice.length">
          <p class="text-sm text-muted-foreground">Bu dersten 3 yeni soru. Sadece alıştırma: tekrar programına eklenmez.</p>
          <ElfButton variant="outline" class="self-start" :loading="generating" @click="generate"><Sparkles />Bana yeni soru sor</ElfButton>
        </template>
        <template v-else>
          <p class="text-sm text-muted-foreground">Alıştırma soruları kaydedilmez; tekrar programını etkilemez.</p>
          <QuizRunner :questions="practice" :answer-fn="practiceFn">
            <template #done>
              <ElfButton variant="outline" class="self-start" :loading="generating" @click="generate"><Sparkles />Yeni sorular üret</ElfButton>
            </template>
          </QuizRunner>
        </template>
      </section>
    </template>
  </div>
</template>
