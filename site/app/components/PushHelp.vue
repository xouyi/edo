<script setup lang="ts">
import { FolderOpen } from '@lucide/vue'

defineProps<{ title: string; description: string }>()
const commands = 'edo login\nedo init\nedo new ilk-ders\nedo push'
</script>

<template>
  <ElfEmpty class="mx-auto w-full max-w-xl">
    <ElfEmptyHeader>
      <ElfEmptyMedia variant="icon"><FolderOpen /></ElfEmptyMedia>
      <ElfEmptyTitle>{{ title }}</ElfEmptyTitle>
      <ElfEmptyDescription>{{ description }}</ElfEmptyDescription>
    </ElfEmptyHeader>
    <ElfEmptyContent class="w-full text-left">
      <p class="mb-2 text-sm text-muted-foreground">
        Önce Ayarlar'dan bir API anahtarı oluştur, sonra proje klasöründe şunları çalıştır:
      </p>
      <ElfCodeBlock :code="commands" lang="bash" filename="terminal" class="w-full" />
      <NuxtLink to="/settings" class="mt-3 inline-block text-sm text-primary underline underline-offset-4">API anahtarı oluştur</NuxtLink>
    </ElfEmptyContent>
  </ElfEmpty>
</template>
