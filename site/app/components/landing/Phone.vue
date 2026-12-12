<script setup lang="ts">
import { Check, CircleHelp, Lightbulb, NotebookPen, Send } from '@lucide/vue'

// A lesson as the site shows it, built from the same components. It is a picture: nothing here calls an API.
const tab = ref('read')
const order = ['read', 'quiz', 'ask']
let timer: ReturnType<typeof setInterval> | undefined

function stop() {
  if (timer) clearInterval(timer)
  timer = undefined
}
onMounted(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  timer = setInterval(() => {
    tab.value = order[(order.indexOf(tab.value) + 1) % order.length]!
  }, 5200)
})
onBeforeUnmount(stop)

const code = `await auth.refreshSession()
// the old token is now dead`
</script>

<template>
  <div class="lp-phone" role="group" aria-label="Preview of a lesson on the edo site" @pointerdown="stop" @focusin="stop">
    <div class="lp-screen">
      <div class="flex h-full flex-col px-4 pt-3">
        <div class="mx-auto mb-3 h-1.5 w-16 rounded-full bg-muted" aria-hidden="true" />
        <p class="text-xs text-muted-foreground">my-api · lesson 3 of 5</p>
        <h3 class="mt-1 text-lg font-semibold leading-snug tracking-tight">Why the refresh token rotates</h3>
        <div class="mt-2 flex items-center gap-2">
          <ElfBadge variant="secondary">6 min</ElfBadge>
          <ElfBadge variant="outline">v2</ElfBadge>
        </div>

        <ElfTabs v-model="tab" class="mt-4 min-h-0 flex-1">
          <ElfTabsList aria-label="Lesson sections" class="h-auto w-full">
            <ElfTabsTrigger value="read" class="min-h-11 flex-1"><NotebookPen class="size-4" />Read</ElfTabsTrigger>
            <ElfTabsTrigger value="quiz" class="min-h-11 flex-1"><Lightbulb class="size-4" />Quiz</ElfTabsTrigger>
            <ElfTabsTrigger value="ask" class="min-h-11 flex-1"><CircleHelp class="size-4" />Ask</ElfTabsTrigger>
          </ElfTabsList>

          <ElfTabsContent value="read" class="lp-swap pt-4">
            <p class="text-[0.95rem] leading-relaxed">
              Each time the app trades a refresh token for a new session, the old token stops working. If someone copied it, their copy dies
              the next time you open the app.
            </p>
            <ElfCodeBlock :code="code" lang="ts" :copyable="false" wrap class="mt-3 text-xs" />
          </ElfTabsContent>

          <ElfTabsContent value="quiz" class="lp-swap pt-4">
            <p class="text-sm text-muted-foreground">Question 1 of 3</p>
            <p class="mt-1 font-medium leading-snug">What happens to the old refresh token after a refresh?</p>
            <ul class="mt-3 flex flex-col gap-2 text-sm">
              <li class="rounded-lg border px-3 py-2.5 text-muted-foreground">It stays valid for 30 days</li>
              <li class="flex items-center justify-between gap-2 rounded-lg border border-primary bg-primary/10 px-3 py-2.5">
                It stops working<Check class="size-4 shrink-0 text-primary" />
              </li>
              <li class="rounded-lg border px-3 py-2.5 text-muted-foreground">It is renewed with the session</li>
            </ul>
          </ElfTabsContent>

          <ElfTabsContent value="ask" class="lp-swap pt-4">
            <div class="flex flex-col gap-3 text-sm">
              <p class="ml-8 self-end rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-primary-foreground">Why not keep one token for 30 days?</p>
              <p class="mr-6 rounded-2xl rounded-bl-sm bg-muted px-3 py-2 leading-relaxed">
                A stolen token would then work for all 30 days. Rotation limits it to one use. Section 2 of this lesson covers two tabs refreshing at once.
              </p>
            </div>
            <div class="mt-3 flex items-center justify-between rounded-lg border px-3 py-2 text-sm text-muted-foreground">
              Ask about this lesson<Send class="size-4" />
            </div>
          </ElfTabsContent>
        </ElfTabs>
      </div>

      <div class="lp-screen-fade">
        <ElfButton size="lg" class="h-11 w-full" tabindex="-1"><Check />Mark as done</ElfButton>
      </div>
    </div>
  </div>
</template>
