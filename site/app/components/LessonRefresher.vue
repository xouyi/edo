<script setup lang="ts">
import { Sparkles, X } from '@lucide/vue'

const props = defineProps<{ project: string; lesson: string }>()
const summary = ref('')
const busy = ref(false)

async function load() {
  if (busy.value) return
  busy.value = true
  try {
    summary.value = (await api<{ summary: string }>(`/api/app/lesson/${props.project}/${props.lesson}/summary`, { method: 'POST' })).summary
  } catch (e) {
    toast.error('Could not get the refresher', { description: aiErrorMessage(e) })
  } finally {
    busy.value = false
  }
}
// The trigger lives in the lesson's menu: the page calls load().
defineExpose({ load, busy })
</script>

<template>
  <section v-if="busy || summary" class="pop-in mb-8 rounded-xl bg-muted/50 p-4 md:p-5" aria-label="Quick refresher" :aria-busy="busy">
    <div class="mb-2 flex items-center justify-between gap-2">
      <h2 class="flex items-center gap-1.5 text-sm font-semibold"><Sparkles class="size-4 text-primary" />Quick refresher</h2>
      <ElfButton v-if="summary" variant="ghost" size="icon" class="-my-1 -mr-2 size-11 md:size-9" aria-label="Close the refresher" @click="summary = ''"><X /></ElfButton>
    </div>
    <div v-if="busy" class="flex flex-col gap-2"><ElfSkeleton class="h-4 w-full" /><ElfSkeleton class="h-4 w-5/6" /><ElfSkeleton class="h-4 w-2/3" /></div>
    <div v-else class="text-sm"><ClientOnly><ElfMarkdown :source="summary" /></ClientOnly></div>
  </section>
</template>
