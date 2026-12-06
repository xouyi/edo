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
    toast.error('Özet alınamadı', { description: aiErrorMessage(e) })
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <ElfButton v-if="!summary" variant="outline" size="sm" class="self-start" :loading="busy" @click="load"><Sparkles />Bu dersi unuttuysam özetle</ElfButton>
    <ElfCard v-else>
      <ElfCardHeader><ElfCardTitle class="text-base">Kısa hatırlatma</ElfCardTitle></ElfCardHeader>
      <ElfCardContent class="text-sm">
        <ClientOnly><ElfMarkdown :source="summary" /></ClientOnly>
        <ElfButton variant="ghost" size="sm" class="mt-2" @click="summary = ''">Kapat</ElfButton>
      </ElfCardContent>
    </ElfCard>
  </div>
</template>
