<script setup lang="ts">
import { FolderOpen } from '@lucide/vue'

defineProps<{ title: string; description: string }>()

const KEY = 'edo:hint:setup-dismissed'
const commands = 'edo login\nedo init --agents claude,codex,antigravity'

// The steps can be hidden once you know them. The choice is remembered in this browser only.
const hidden = ref(false)
onMounted(() => {
  try {
    hidden.value = localStorage.getItem(KEY) === '1'
  } catch { /* storage unavailable: always show the steps */ }
})
function setHidden(v: boolean) {
  hidden.value = v
  try {
    if (v) localStorage.setItem(KEY, '1')
    else localStorage.removeItem(KEY)
  } catch { /* ignore */ }
}
</script>

<template>
  <ElfEmpty class="mx-auto w-full max-w-xl">
    <ElfEmptyHeader>
      <ElfEmptyMedia variant="icon"><FolderOpen /></ElfEmptyMedia>
      <ElfEmptyTitle>{{ title }}</ElfEmptyTitle>
      <ElfEmptyDescription>{{ description }}</ElfEmptyDescription>
    </ElfEmptyHeader>
    <ElfEmptyContent class="w-full text-left">
      <template v-if="!hidden">
        <p class="mb-2 text-sm text-muted-foreground">
          First create an API key in Settings. Then, in your project folder, run:
        </p>
        <ElfCodeBlock :code="commands" lang="bash" filename="terminal" class="w-full" />
        <p class="mt-3 text-sm text-muted-foreground">
          Ask your agent for a lesson (for example “I didn't understand this, make a lesson”), then run <code>edo push</code>.
        </p>
        <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-0 text-sm">
          <NuxtLink to="/settings" class="inline-flex min-h-11 items-center text-primary underline underline-offset-4">Create an API key</NuxtLink>
          <NuxtLink to="/guide" class="inline-flex min-h-11 items-center text-primary underline underline-offset-4">Read the guide</NuxtLink>
          <ElfButton variant="ghost" size="sm" class="ml-auto min-h-11" @click="setHidden(true)">Hide these steps</ElfButton>
        </div>
      </template>
      <div v-else class="flex flex-wrap items-center gap-x-4 gap-y-0 text-sm">
        <NuxtLink to="/guide" class="inline-flex min-h-11 items-center text-primary underline underline-offset-4">Read the guide</NuxtLink>
        <ElfButton variant="ghost" size="sm" class="min-h-11" @click="setHidden(false)">Show setup steps</ElfButton>
      </div>
    </ElfEmptyContent>
  </ElfEmpty>
</template>
