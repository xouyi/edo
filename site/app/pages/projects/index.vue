<script setup lang="ts">
import { FolderKanban } from '@lucide/vue'

useHead({ title: 'Projects · edo' })
interface P { slug: string; title: string; description: string; language: string; lessons: number; done: number; minutes: number }
const { data, error, status } = await useApiFetch<{ projects: P[] }>('/api/app/projects')
const query = ref('')
const shown = computed(() => {
  const q = query.value.trim().toLowerCase()
  return (data.value?.projects ?? []).filter((p) => !q || p.title.toLowerCase().includes(q))
})
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader title="Projects" description="Every codebase and topic your agents have written lessons about." />
    <div v-if="status === 'pending'" class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true">
      <ElfCard v-for="i in 3" :key="i"><ElfCardContent class="flex flex-col gap-3 py-5"><ElfSkeleton class="h-6 w-2/3" /><ElfSkeleton class="h-4 w-full" /><ElfSkeleton class="h-2 w-full" /><ElfSkeleton class="h-4 w-1/2" /></ElfCardContent></ElfCard>
    </div>
    <ElfAlert v-else-if="error" variant="destructive"><ElfAlertTitle>Could not load projects</ElfAlertTitle><ElfAlertDescription>Refresh the page to try again.</ElfAlertDescription></ElfAlert>
    <PushHelp v-else-if="!data?.projects.length" title="No projects yet" description="Run edo push in a project folder and the project shows up here." />
    <template v-else>
      <ElfInput v-if="data.projects.length > 4" v-model="query" type="search" aria-label="Search projects" placeholder="Search projects" class="h-11 md:max-w-sm" />
      <div class="stagger grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <ElfCard v-for="p in shown" :key="p.slug" class="relative transition-colors hover:border-primary/50 active:scale-[0.99] motion-reduce:transition-none">
          <ElfCardHeader>
            <ElfCardTitle as="h2" class="flex items-center gap-2">
              <FolderKanban class="size-4 shrink-0 text-primary" aria-hidden="true" />
              <NuxtLink :to="`/projects/${p.slug}`" class="after:absolute after:inset-0">{{ p.title }}</NuxtLink>
            </ElfCardTitle>
            <ElfCardDescription v-if="p.description" class="line-clamp-2">{{ p.description }}</ElfCardDescription>
          </ElfCardHeader>
          <ElfCardContent class="flex flex-col gap-2">
            <ElfProgress :model-value="p.done" :max="Math.max(p.lessons, 1)" :label="`${p.title} progress`" />
            <p class="text-sm text-muted-foreground">{{ p.done }} of {{ p.lessons }} lessons done · {{ p.minutes }} min total</p>
          </ElfCardContent>
        </ElfCard>
      </div>
      <p v-if="!shown.length" class="text-sm text-muted-foreground">No project matches “{{ query }}”.</p>
    </template>
  </div>
</template>
