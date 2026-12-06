<script setup lang="ts">
useHead({ title: 'Projeler · edo' })
interface P { slug: string; title: string; description: string; language: string; lessons: number; done: number; minutes: number }
const { data, error, status } = await useApiFetch<{ projects: P[] }>('/api/app/projects')
</script>

<template>
  <div class="flex flex-col gap-6">
    <h1 class="text-2xl font-bold">Projeler</h1>
    <ElfSkeleton v-if="status === 'pending'" class="h-32 w-full" />
    <p v-else-if="error" role="alert" class="text-destructive-text">Projeler yüklenemedi.</p>
    <PushHelp v-else-if="!data?.projects.length" title="Henüz proje yok" description="Bir proje klasöründe edo push çalıştırdığında proje burada belirir." />
    <div v-else class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <ElfCard v-for="p in data.projects" :key="p.slug" class="relative transition-colors hover:border-primary/50">
        <ElfCardHeader>
          <ElfCardTitle as="h2">
            <NuxtLink :to="`/projects/${p.slug}`" class="after:absolute after:inset-0">{{ p.title }}</NuxtLink>
          </ElfCardTitle>
          <ElfCardDescription v-if="p.description">{{ p.description }}</ElfCardDescription>
        </ElfCardHeader>
        <ElfCardContent class="flex flex-col gap-2">
          <ElfProgress :model-value="p.done" :max="Math.max(p.lessons, 1)" :label="`${p.title} ilerlemesi`" />
          <p class="text-sm text-muted-foreground">{{ p.done }} / {{ p.lessons }} ders bitti · toplam {{ p.minutes }} dk</p>
        </ElfCardContent>
      </ElfCard>
    </div>
  </div>
</template>
