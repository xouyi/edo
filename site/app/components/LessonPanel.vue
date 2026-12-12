<script setup lang="ts">
import { CircleHelp, Lightbulb } from '@lucide/vue'

defineProps<{ project: string; lesson: string; latest: boolean; surface?: 'card' | 'background' }>()
const tab = defineModel<'quiz' | 'ask'>('tab', { default: 'quiz' })
const quote = defineModel<string>('quote', { default: '' })
</script>

<template>
  <ElfTabs v-model="tab" class="flex min-h-full shrink-0 flex-col">
    <!-- Sticky: after a long chat the tabs stay one tap away (the container's own 1rem padding is cancelled by the negative margins). -->
    <div class="sticky -top-4 z-10 -mx-4 -mt-4 px-4 pb-2 pt-4" :class="surface === 'card' ? 'bg-card' : 'bg-background'">
    <ElfTabsList aria-label="Lesson tools" class="w-full">
      <ElfTabsTrigger value="quiz" class="min-h-11 flex-1"><Lightbulb class="size-4" />Quiz</ElfTabsTrigger>
      <ElfTabsTrigger value="ask" class="min-h-11 flex-1"><CircleHelp class="size-4" />Ask</ElfTabsTrigger>
    </ElfTabsList>
    </div>
    <!-- force-mount: both tools stay alive while hidden, so switching tabs keeps quiz progress and the chat draft. -->
    <ElfTabsContent value="quiz" force-mount class="flex-none pt-4 data-[state=inactive]:hidden"><LessonQuiz :project="project" :lesson="lesson" :latest="latest" /></ElfTabsContent>
    <ElfTabsContent value="ask" force-mount class="flex-none pt-4 data-[state=inactive]:hidden"><LessonChat v-model:quote="quote" :project="project" :lesson="lesson" /></ElfTabsContent>
  </ElfTabs>
</template>
