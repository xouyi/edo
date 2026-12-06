<script setup lang="ts">
import { CircleHelp, Lightbulb } from '@lucide/vue'

defineProps<{ project: string; lesson: string; latest: boolean }>()
const tab = defineModel<'quiz' | 'ask'>('tab', { default: 'quiz' })
const quote = defineModel<string>('quote', { default: '' })
</script>

<template>
  <ElfTabs v-model="tab" class="flex min-h-0 flex-1 flex-col">
    <ElfTabsList aria-label="Lesson tools" class="w-full">
      <ElfTabsTrigger value="quiz" class="min-h-10 flex-1"><Lightbulb class="size-4" />Quiz</ElfTabsTrigger>
      <ElfTabsTrigger value="ask" class="min-h-10 flex-1"><CircleHelp class="size-4" />Ask</ElfTabsTrigger>
    </ElfTabsList>
    <ElfTabsContent value="quiz" class="pt-4"><LessonQuiz :project="project" :lesson="lesson" :latest="latest" /></ElfTabsContent>
    <ElfTabsContent value="ask" class="pt-4"><LessonChat v-model:quote="quote" :project="project" :lesson="lesson" /></ElfTabsContent>
  </ElfTabs>
</template>
