<script setup lang="ts">
import { ChevronRight, FolderKanban } from '@lucide/vue'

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
  <div class="mx-auto flex max-w-4xl flex-col gap-6 md:gap-8 2xl:max-w-[88rem]">
    <PageHeader title="Projects" description="Every codebase and topic your agents have written lessons about." />
    <div v-if="status === 'pending'" class="flex flex-col divide-y" aria-busy="true">
      <div v-for="i in 3" :key="i" class="flex flex-col gap-2.5 py-5"><ElfSkeleton class="h-6 w-1/2" /><ElfSkeleton class="h-4 w-full" /><ElfSkeleton class="h-1.5 w-full max-w-xs" /></div>
    </div>
    <ElfAlert v-else-if="error" variant="destructive"><ElfAlertTitle>Could not load projects</ElfAlertTitle><ElfAlertDescription>Refresh the page to try again.</ElfAlertDescription></ElfAlert>
    <PushHelp v-else-if="!data?.projects.length" title="No projects yet" description="Run edo push in a project folder and the project shows up here." />
    <template v-else>
      <ElfInput v-if="data.projects.length > 4" v-model="query" type="search" aria-label="Search projects" placeholder="Search projects" class="h-11 md:max-w-sm" />
      <ul class="stagger flex flex-col 2xl:grid 2xl:grid-cols-2 2xl:gap-5">
        <li v-for="p in shown" :key="p.slug" class="relative -mx-3 flex items-center gap-4 rounded-xl px-3 py-5 not-first:before:absolute not-first:before:inset-x-3 not-first:before:top-0 not-first:before:border-t not-first:before:border-border/70 not-first:before:content-[''] 2xl:mx-0 2xl:border 2xl:bg-card/40 2xl:px-5 2xl:before:hidden transition-colors hover:bg-accent/60 active:bg-accent motion-reduce:transition-none">
          <span class="hidden size-11 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground sm:flex" aria-hidden="true"><FolderKanban class="size-5" /></span>
          <div class="flex min-w-0 flex-1 flex-col gap-1.5">
            <h2 class="text-balance text-lg font-semibold leading-snug">
              <NuxtLink :to="`/projects/${p.slug}`" class="rounded-sm after:absolute after:inset-0">{{ p.title }}</NuxtLink>
            </h2>
            <p v-if="p.description" class="line-clamp-2 text-sm text-muted-foreground">{{ p.description }}</p>
            <div class="flex items-center gap-3 pt-1">
              <ElfProgress :model-value="p.done" :max="Math.max(p.lessons, 1)" size="sm" :label="`${p.title} progress`" class="max-w-48" />
              <p class="text-xs text-muted-foreground"><span class="tabular-nums">{{ p.done }} of {{ p.lessons }}</span> done · {{ p.minutes }} min</p>
            </div>
          </div>
          <ChevronRight class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </li>
      </ul>
      <p v-if="!shown.length" class="text-sm text-muted-foreground">No project matches “{{ query }}”.</p>
    </template>
  </div>
</template>
