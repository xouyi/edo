<script setup lang="ts">
import { ArrowRight, Check, Lightbulb, PartyPopper } from '@lucide/vue'

const props = defineProps<{
  finished: boolean
  hasUpdate: boolean
  busy: boolean
  questionCount: number
  next: { slug: string; title: string; minutes: number } | null
  project: string
  /** Quiz and Ask are shown beside the text on wide screens; elsewhere they open on top of it. */
  isLatest: boolean
}>()
const emit = defineEmits<{ finish: []; quiz: [] }>()
const nextTo = computed(() => (props.next ? `/projects/${props.project}/${props.next.slug}` : `/projects/${props.project}`))
</script>

<template>
  <section aria-labelledby="finish-h" class="rounded-2xl border bg-card p-5 md:p-6" :class="finished && 'border-success/50'">
    <div class="flex items-start gap-3">
      <span class="flex size-10 shrink-0 items-center justify-center rounded-full" :class="finished ? 'bg-success/15 text-success-text' : 'bg-primary/15 text-primary'">
        <component :is="finished ? PartyPopper : Check" class="size-5" />
      </span>
      <div class="min-w-0">
        <h2 id="finish-h" class="text-lg font-semibold leading-snug">{{ finished ? 'Lesson done' : hasUpdate ? 'You reached the end of the update' : 'You reached the end' }}</h2>
        <p class="mt-1 text-sm text-muted-foreground">
          <template v-if="finished && questionCount">Its {{ questionCount }} {{ questionCount === 1 ? 'question comes' : 'questions come' }} back in Review tomorrow. You can try the quiz now too.</template>
          <template v-else-if="finished">Nice. Pick up the next one whenever you are ready.</template>
          <template v-else-if="!isLatest">This is an older version. Open the latest one to mark the lesson done.</template>
          <template v-else>Mark it done to schedule its quiz questions for review tomorrow.</template>
        </p>
      </div>
    </div>

    <div class="mt-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
      <ElfButton v-if="!finished && isLatest" size="lg" class="min-h-12 sm:min-w-44" :loading="busy" @click="emit('finish')">
        <Check />{{ hasUpdate ? 'I read the update' : 'Mark as done' }}
      </ElfButton>
      <ElfButton v-if="questionCount && isLatest" size="lg" :variant="finished && !next ? 'default' : 'secondary'" class="min-h-12" @click="emit('quiz')">
        <Lightbulb />Take the quiz
      </ElfButton>
      <ElfButton v-if="next" as-child size="lg" :variant="finished ? 'default' : 'outline'" class="min-h-12 sm:ml-auto sm:max-w-sm">
        <NuxtLink :to="nextTo" class="min-w-0">
          <span class="min-w-0 truncate">Next: {{ next.title }}</span>
          <span class="shrink-0 text-xs opacity-80">{{ next.minutes }} min</span>
          <ArrowRight class="shrink-0" />
        </NuxtLink>
      </ElfButton>
      <ElfButton v-else-if="finished" as-child size="lg" variant="outline" class="min-h-12 sm:ml-auto">
        <NuxtLink :to="`/projects/${project}`">Back to the project</NuxtLink>
      </ElfButton>
    </div>
  </section>
</template>
