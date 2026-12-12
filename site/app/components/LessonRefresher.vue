<script setup lang="ts">
import { Sparkles } from '@lucide/vue'

const props = defineProps<{ project: string; lesson: string }>()
const summary = ref('')
const busy = ref(false)

async function load() {
  busy.value = true
  try {
    summary.value = (await api<{ summary: string }>(`/api/app/lesson/${props.project}/${props.lesson}/summary`, { method: 'POST' })).summary
  } catch (e) {
    toast.error('Could not get the refresher', { description: aiErrorMessage(e) })
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <ElfButton v-if="!summary" variant="outline" size="sm" class="min-h-11 self-start" :loading="busy" @click="load"><Sparkles />Remind me what this lesson said</ElfButton>
    <ElfCard v-else>
      <ElfCardHeader><ElfCardTitle class="text-base">Quick refresher</ElfCardTitle></ElfCardHeader>
      <ElfCardContent class="text-sm">
        <ClientOnly><ElfMarkdown :source="summary" /></ClientOnly>
        <ElfButton variant="ghost" size="sm" class="mt-2 min-h-11" @click="summary = ''">Close</ElfButton>
      </ElfCardContent>
    </ElfCard>
  </div>
</template>
