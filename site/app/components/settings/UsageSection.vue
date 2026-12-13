<script setup lang="ts">
// Settings -> Usage: what this account stores against its limits (read only). Owners have none.
interface Counts { projects: number; lessons: number; activeKeys: number; openFeedback: number; storageBytes: number }
interface Resp { owner: boolean; limits: (Counts & { versionsPerLesson: number; chatMessagesPerLesson: number }) | null; usage: Counts | null }
const { data, error } = await useApiFetch<Resp>('/api/app/account/usage')

const mb = (b: number) => `${(b / 1048576).toFixed(b < 10 * 1048576 ? 1 : 0)} MB`
const rows = computed(() => {
  const d = data.value
  if (!d?.usage || !d.limits) return []
  const { usage: u, limits: l } = d
  return [
    { id: 'projects', label: 'Projects', used: u.projects, max: l.projects, text: `${u.projects} of ${l.projects}` },
    { id: 'lessons', label: 'Lessons', used: u.lessons, max: l.lessons, text: `${u.lessons} of ${l.lessons}` },
    { id: 'storage', label: 'Stored data', used: u.storageBytes, max: l.storageBytes, text: `${mb(u.storageBytes)} of ${mb(l.storageBytes)}` },
    { id: 'keys', label: 'Active API keys', used: u.activeKeys, max: l.activeKeys, text: `${u.activeKeys} of ${l.activeKeys}` },
    { id: 'feedback', label: 'Open feedback', used: u.openFeedback, max: l.openFeedback, text: `${u.openFeedback} of ${l.openFeedback}` },
  ]
})
</script>

<template>
  <section class="flex flex-col gap-4" aria-labelledby="usage-h">
    <div>
      <h2 id="usage-h" class="text-lg font-semibold">Usage</h2>
      <p class="text-sm text-muted-foreground">
        What your account stores. Stored data is lesson files and text, chat messages and chat images. Each lesson keeps up to
        {{ data?.limits?.versionsPerLesson ?? 100 }} versions and each lesson chat up to {{ data?.limits?.chatMessagesPerLesson ?? 2000 }} messages.
      </p>
    </div>
    <p v-if="error" role="alert" class="text-destructive-text">Could not load your usage.</p>
    <ElfSkeleton v-else-if="!data" class="h-24 w-full" aria-busy="true" />
    <p v-else-if="data.owner" class="border-y py-3.5 text-sm">No limits on this account.</p>
    <ul v-else class="flex flex-col divide-y border-y">
      <li v-for="r in rows" :key="r.id" class="flex flex-col gap-1.5 py-3">
        <div class="flex items-baseline justify-between gap-4">
          <span class="font-medium">{{ r.label }}</span>
          <span class="text-sm text-muted-foreground tabular-nums">{{ r.text }}</span>
        </div>
        <ElfProgress :model-value="Math.min(r.used, r.max)" :max="r.max" size="sm" :label="`${r.label} used`" />
      </li>
    </ul>
  </section>
</template>
