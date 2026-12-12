<script setup lang="ts">
import { ArrowRight, Check, Lightbulb, MessageSquarePlus, PartyPopper } from '@lucide/vue'

const props = defineProps<{
  finished: boolean
  hasUpdate: boolean
  busy: boolean
  questionCount: number
  next: { slug: string; title: string; minutes: number } | null
  project: string
  /** Older versions cannot be marked done. */
  isLatest: boolean
}>()
const emit = defineEmits<{ finish: []; quiz: []; feedback: [] }>()
const nextTo = computed(() => (props.next ? `/projects/${props.project}/${props.next.slug}` : `/projects/${props.project}`))
</script>

<template>
  <section aria-labelledby="finish-h" class="border-t pt-8">
    <div class="flex items-start gap-3.5">
      <span class="flex size-10 shrink-0 items-center justify-center rounded-full" :class="finished ? 'bg-success/15 text-success-text' : 'bg-muted text-muted-foreground'">
        <component :is="finished ? PartyPopper : Check" class="size-5" />
      </span>
      <div class="min-w-0">
        <h2 id="finish-h" class="text-xl font-semibold leading-snug">{{ finished ? 'Lesson done' : hasUpdate ? 'You reached the end of the update' : 'You reached the end' }}</h2>
        <p class="mt-1 text-pretty text-sm text-muted-foreground md:text-base">
          <template v-if="finished && questionCount">Its {{ questionCount }} {{ questionCount === 1 ? 'question comes' : 'questions come' }} back in Review tomorrow. You can try the quiz now too.</template>
          <template v-else-if="finished">Nice. Pick up the next one whenever you are ready.</template>
          <template v-else-if="!isLatest">This is an older version. Open the latest one to mark the lesson done.</template>
          <template v-else>Mark it done to schedule its quiz questions for review tomorrow.</template>
        </p>
      </div>
    </div>

    <!-- One main button, the rest quiet. On a phone the main button is full width. -->
    <div v-if="(!finished && isLatest) || (questionCount && isLatest)" class="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center">
      <ElfButton v-if="!finished && isLatest" size="lg" class="min-h-12 sm:px-8" :loading="busy" @click="emit('finish')">
        <Check />{{ hasUpdate ? 'I read the update' : 'Mark as done' }}
      </ElfButton>
      <ElfButton v-if="questionCount && isLatest" size="lg" variant="outline" class="min-h-12" @click="emit('quiz')">
        <Lightbulb />Take the quiz
      </ElfButton>
    </div>

    <div v-if="next" class="mt-8">
      <p class="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Up next</p>
      <NuxtLink :to="nextTo" class="group flex min-h-16 items-center gap-4 rounded-xl border px-4 py-3 transition-colors hover:border-primary/50 hover:bg-accent/50 active:bg-accent" :class="finished && 'border-primary/40 bg-accent/30'">
        <span class="min-w-0 flex-1">
          <span class="block text-pretty font-semibold leading-snug">{{ next.title }}</span>
          <span class="text-sm text-muted-foreground">{{ next.minutes }} min</span>
        </span>
        <ArrowRight class="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
      </NuxtLink>
    </div>
    <ElfButton v-else-if="finished" as-child size="lg" variant="outline" class="mt-6 min-h-12">
      <NuxtLink :to="`/projects/${project}`">Back to the project</NuxtLink>
    </ElfButton>

    <ElfButton variant="ghost" size="sm" class="-ml-2 mt-6 min-h-9 pointer-coarse:min-h-11 text-muted-foreground " @click="emit('feedback')"><MessageSquarePlus />Leave feedback on this lesson</ElfButton>
  </section>
</template>
