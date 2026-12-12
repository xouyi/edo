<script setup lang="ts">
import { Check, MessageSquareWarning, MessageCircleQuestion, NotebookPen, Sparkles } from '@lucide/vue'

const terminal = `# once per project
edo init --agents claude,codex,antigravity

# after the agent has written a lesson
edo validate
edo push`

const intervals = [
  { label: 'Today', note: 'you answer' },
  { label: '1 day', note: 'again' },
  { label: '3 days', note: 'again' },
  { label: '8 days', note: 'again' },
]
</script>

<template>
  <div class="flex flex-col gap-20 md:gap-20 xl:gap-24">
    <!-- 1. quiz -->
    <LandingReveal class="grid grid-cols-1 items-center gap-8 md:grid-cols-2 md:gap-14">
      <div class="flex flex-col gap-3">
        <p class="text-sm font-medium text-primary">Quizzes that come back</p>
        <h3 class="text-2xl font-semibold tracking-tight text-balance md:text-3xl">Answer once, remember for good.</h3>
        <p class="leading-relaxed text-muted-foreground">
          Every lesson can carry a short quiz. Questions return after a day, then three, then further apart each time you get one right.
          A wrong answer sends it back to tomorrow.
        </p>
      </div>
      <div class="lp-frame flex flex-col gap-5 p-5 sm:p-6">
        <div class="flex flex-col gap-3">
          <p class="text-xs uppercase tracking-wider text-muted-foreground">Review · due today</p>
          <p class="font-medium leading-snug">Why does the app rotate the refresh token on every refresh?</p>
          <div class="rounded-lg border border-success/50 bg-success/10 px-3 py-2.5 text-sm">
            <span class="flex items-start gap-2"><Check class="mt-0.5 size-4 shrink-0 text-success-text" />A stolen token works only once, so a leak ends at the next refresh.</span>
          </div>
        </div>
        <div>
          <p class="mb-3 text-xs uppercase tracking-wider text-muted-foreground">If you got it right</p>
          <ol class="relative grid grid-cols-4 gap-1" aria-label="Review schedule">
            <span class="absolute left-[12.5%] right-[12.5%] top-[0.6rem] h-px bg-border" aria-hidden="true" />
            <span class="lp-track-fill absolute left-[12.5%] right-[12.5%] top-[0.6rem] h-px bg-primary" aria-hidden="true" />
            <li v-for="(it, i) in intervals" :key="it.label" class="relative flex flex-col items-center gap-2 text-center">
              <span
                class="z-10 size-[1.35rem] rounded-full border-2 bg-card"
                :class="i === 0 ? 'border-primary bg-primary' : 'border-primary'"
                aria-hidden="true"
              />
              <span class="text-sm font-medium">{{ it.label }}</span>
            </li>
          </ol>
        </div>
      </div>
    </LandingReveal>

    <!-- 2. unclear -->
    <LandingReveal class="grid grid-cols-1 items-center gap-8 md:grid-cols-2 md:gap-14">
      <div class="flex flex-col gap-3 md:order-2">
        <p class="text-sm font-medium text-primary">Mark what you did not get</p>
        <h3 class="text-2xl font-semibold tracking-tight text-balance md:text-3xl">Your confusion goes back to the source.</h3>
        <p class="leading-relaxed text-muted-foreground">
          Select the sentence that lost you and say so. The mark is saved with the lesson. Your agent reads it, rewrites that part, and
          the lesson comes back marked “Updated”.
        </p>
      </div>
      <div class="lp-frame p-5 sm:p-6 md:order-1">
        <p class="text-[0.95rem] leading-relaxed">
          Rotation limits the damage of a leak.
          <mark class="rounded-sm bg-primary/20 px-0.5 text-foreground underline decoration-primary decoration-2 underline-offset-4">The server stores only a hash of the newest token and compares it on every refresh.</mark>
          After that the session carries on as usual.
        </p>
        <div class="mt-4 grid grid-cols-2 gap-1 rounded-xl border bg-popover p-1 shadow-lg sm:flex sm:flex-wrap" role="group" aria-label="Selection actions (preview)">
          <ElfButton size="sm" class="h-11 flex-1 sm:h-9"><MessageSquareWarning />I didn't get this</ElfButton>
          <ElfButton size="sm" variant="ghost" class="h-11 flex-1 sm:h-9">Add a note</ElfButton>
          <ElfButton size="sm" variant="ghost" class="h-11 flex-1 sm:h-9">Explain more</ElfButton>
          <ElfButton size="sm" variant="ghost" class="h-11 flex-1 sm:h-9">Ask about this</ElfButton>
        </div>
      </div>
    </LandingReveal>

    <!-- 3. terminal -->
    <LandingReveal class="grid grid-cols-1 items-center gap-8 md:grid-cols-2 md:gap-14">
      <div class="flex flex-col gap-3">
        <p class="text-sm font-medium text-primary">Lives in your repo</p>
        <h3 class="text-2xl font-semibold tracking-tight text-balance md:text-3xl">Two commands, then you are done at the desk.</h3>
        <p class="leading-relaxed text-muted-foreground">
          <code class="rounded bg-muted px-1.5 py-0.5 text-[0.9em]">edo init</code> adds a <code class="rounded bg-muted px-1.5 py-0.5 text-[0.9em]">.edo/</code> folder and the lesson-writing skills to a project.
          <code class="rounded bg-muted px-1.5 py-0.5 text-[0.9em]">edo push</code> uploads what changed. The folder stays the source of truth; the site never edits a lesson.
        </p>
      </div>
      <div class="lp-frame p-2 sm:p-3">
        <ElfCodeBlock :code="terminal" lang="bash" filename="terminal" header wrap :copyable="false" class="w-full" />
      </div>
    </LandingReveal>

    <!-- 4. tutor -->
    <LandingReveal class="grid grid-cols-1 items-center gap-8 md:grid-cols-2 md:gap-14">
      <div class="flex flex-col gap-3 md:order-2">
        <p class="text-sm font-medium text-primary">A tutor per lesson</p>
        <h3 class="text-2xl font-semibold tracking-tight text-balance md:text-3xl">Ask in the moment, answered from the lesson.</h3>
        <p class="leading-relaxed text-muted-foreground">
          The Ask tab is Claude, answering from the text you are reading. A quick answer helps you now and leaves the lesson alone.
          If the lesson itself is wrong or thin, mark it and let the agent fix it.
        </p>
      </div>
      <div class="lp-frame flex flex-col gap-3 p-5 text-sm sm:p-6 md:order-1">
        <p class="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground"><MessageCircleQuestion class="size-4" />Ask · Why the refresh token rotates</p>
        <p class="ml-10 self-end rounded-2xl rounded-br-sm bg-primary px-3.5 py-2.5 text-primary-foreground">What if two tabs refresh at the same time?</p>
        <p class="mr-8 rounded-2xl rounded-bl-sm bg-muted px-3.5 py-2.5 leading-relaxed">
          The second request carries a token that is already dead, so it fails. Section 2 shows the fix: share one refresh between tabs.
        </p>
        <p class="flex items-center gap-2 text-xs text-muted-foreground"><NotebookPen class="size-3.5 shrink-0" />Answered from section 2<Sparkles class="ml-auto size-3.5 shrink-0" /></p>
      </div>
    </LandingReveal>
  </div>
</template>
