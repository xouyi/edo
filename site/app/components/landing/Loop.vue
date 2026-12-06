<script setup lang="ts">
import { BookOpen, FilePen, MessageSquareWarning, RefreshCw, Upload } from '@lucide/vue'

const steps = [
  { icon: FilePen, who: 'Agent', title: 'Writes a lesson', text: 'About your code, into .edo/lessons/ in your repo.' },
  { icon: Upload, who: 'You', title: 'Push it', text: 'edo push sends it to your private site.' },
  { icon: BookOpen, who: 'You', title: 'Read it', text: 'On your phone: text, videos, quiz, tutor.' },
  { icon: MessageSquareWarning, who: 'You', title: 'Mark what is unclear', text: 'Select a passage, tap “I didn\'t get this”.' },
  { icon: RefreshCw, who: 'Agent', title: 'Rewrites it', text: 'It pulls your marks, revises, and pushes a new version.' },
]
</script>

<template>
  <div>
    <ol class="relative grid gap-3 md:grid-cols-5 md:gap-4">
      <li v-for="(s, i) in steps" :key="s.title" class="relative flex gap-4 md:flex-col md:gap-3">
        <!-- the rail that joins the steps on a phone -->
        <span v-if="i < steps.length - 1" class="absolute left-[1.35rem] top-12 -bottom-3 w-px bg-border md:hidden" aria-hidden="true" />
        <span
          class="lp-step-node relative z-10 flex size-11 shrink-0 items-center justify-center rounded-full border bg-card"
          :class="s.who === 'Agent' ? 'text-primary' : 'text-foreground'"
          :style="{ '--i': i }"
        >
          <component :is="s.icon" class="size-5" />
        </span>
        <div class="flex min-w-0 flex-col gap-1 pb-4 md:pb-0">
          <p class="text-xs font-medium uppercase tracking-wider" :class="s.who === 'Agent' ? 'text-primary' : 'text-muted-foreground'">
            {{ i + 1 }} · {{ s.who }}
          </p>
          <h3 class="font-semibold leading-snug">{{ s.title }}</h3>
          <p class="text-sm leading-relaxed text-muted-foreground">{{ s.text }}</p>
        </div>
      </li>
    </ol>

    <!-- the return: step 5 leads back to step 3, reading -->
    <div class="mt-2 hidden items-start md:flex" aria-hidden="true">
      <div class="ml-[50%] mr-[10%] flex-1">
        <div class="relative h-9 rounded-b-2xl border-x border-b border-dashed border-primary/60">
          <span class="absolute -top-1.5 -left-[5px] size-2.5 rotate-45 border-l border-t border-primary/80 bg-transparent" />
        </div>
      </div>
    </div>
    <p class="mt-3 flex items-center gap-2 text-sm text-muted-foreground md:justify-center">
      <RefreshCw class="size-4 shrink-0 text-primary" />
      The lesson shows “Updated”. You read the new version, and the loop runs again.
    </p>
  </div>
</template>
