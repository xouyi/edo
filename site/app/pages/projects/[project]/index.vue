<script setup lang="ts">
import { SearchX } from '@lucide/vue'

const route = useRoute()
const slug = route.params.project as string

interface L {
  slug: string; title: string; summary: string; minutes: number; level: string; kind: string; tags: string[]
  version: number; status: 'unread' | 'reading' | 'done'; scroll: number; updated: boolean; openFeedback: number
}
const { data, error, status } = await useApiFetch<{ project: { slug: string; title: string; description: string }; lessons: L[] }>(`/api/app/projects/${slug}`)
if (error.value?.statusCode === 404) throw createError({ statusCode: 404, statusMessage: 'Project not found', fatal: true })
useHead({ title: computed(() => `${data.value?.project.title ?? 'Project'} · edo`) })

const lessons = computed(() => data.value?.lessons ?? [])
const done = computed(() => lessons.value.filter((l) => l.status === 'done').length)
const minutesLeft = computed(() => lessons.value.filter((l) => l.status !== 'done').reduce((n, l) => n + l.minutes, 0))

// Quick filters, all in the browser.
const query = ref('')
const statusFilter = ref('all')
const tagFilter = ref('')
// The status counts follow the search and the tag, so each button says how many lessons it would show.
const matching = (l: L) => (!tagFilter.value || l.tags.includes(tagFilter.value)) && (!query.value.trim() || l.title.toLowerCase().includes(query.value.trim().toLowerCase()))
const counts = computed(() => {
  const m = lessons.value.filter(matching)
  return {
    all: m.length,
    unread: m.filter((l) => l.status === 'unread').length,
    reading: m.filter((l) => l.status === 'reading').length,
    done: m.filter((l) => l.status === 'done').length,
  }
})
const tags = computed(() => [...new Set(lessons.value.flatMap((l) => l.tags))].sort())
const shown = computed(() => {
  return lessons.value.filter((l) => (statusFilter.value === 'all' || l.status === statusFilter.value) && matching(l))
})
function clear() { query.value = ''; statusFilter.value = 'all'; tagFilter.value = '' }
</script>

<template>
  <div class="mx-auto flex max-w-4xl flex-col gap-6 md:gap-7">
    <ElfBreadcrumb class="hidden md:block">
      <ElfBreadcrumbList>
        <ElfBreadcrumbItem><ElfBreadcrumbLink as-child><NuxtLink to="/projects">Projects</NuxtLink></ElfBreadcrumbLink></ElfBreadcrumbItem>
        <ElfBreadcrumbSeparator />
        <ElfBreadcrumbItem><ElfBreadcrumbPage>{{ data?.project.title }}</ElfBreadcrumbPage></ElfBreadcrumbItem>
      </ElfBreadcrumbList>
    </ElfBreadcrumb>

    <template v-if="status === 'pending'">
      <div class="flex flex-col gap-3" aria-busy="true"><ElfSkeleton class="h-9 w-2/3" /><ElfSkeleton class="h-4 w-full max-w-md" /><ElfSkeleton class="h-2 w-full max-w-xs" /></div>
      <ElfSkeleton class="h-11 w-full" />
      <div class="flex flex-col"><LessonRowSkeleton v-for="i in 5" :key="i" /></div>
    </template>
    <template v-else-if="data">
      <div class="flex flex-col gap-4">
        <PageHeader :title="data.project.title" :description="data.project.description" />
        <div class="flex items-center gap-3">
          <ElfProgress :model-value="done" :max="Math.max(lessons.length, 1)" size="sm" label="Project progress" class="max-w-48" />
          <p class="text-sm text-muted-foreground"><span class="tabular-nums">{{ done }} of {{ lessons.length }}</span> lessons done<template v-if="minutesLeft"> · about {{ minutesLeft }} min left</template></p>
        </div>
      </div>
      <PushHelp v-if="!lessons.length" title="No lessons in this project yet" description="Ask your agent for a lesson, then upload it with edo push." />
      <template v-else>
        <LessonFilters v-model:query="query" v-model:status="statusFilter" v-model:tag="tagFilter" :counts="counts" :tags="tags" />
        <p class="sr-only" role="status">{{ shown.length }} {{ shown.length === 1 ? 'lesson' : 'lessons' }} shown</p>
        <ul v-if="shown.length" class="stagger -mt-2 flex flex-col">
          <LessonRow
            v-for="l in shown"
            :key="l.slug"
            :to="`/projects/${slug}/${l.slug}`"
            :title="l.title"
            :summary="l.summary"
            :minutes="l.minutes"
            :level="l.level"
            :kind="l.kind"
            :tags="l.tags"
            :version="l.version"
            :status="l.status"
            :updated="l.updated"
            :scroll="l.scroll"
            :open-feedback="l.openFeedback"
          />
        </ul>
        <ElfEmpty v-else>
          <ElfEmptyHeader>
            <ElfEmptyMedia variant="icon"><SearchX /></ElfEmptyMedia>
            <ElfEmptyTitle>No lesson matches</ElfEmptyTitle>
            <ElfEmptyDescription>Try another word or clear the filters.</ElfEmptyDescription>
          </ElfEmptyHeader>
          <ElfButton variant="outline" class="min-h-11" @click="clear">Clear filters</ElfButton>
        </ElfEmpty>
      </template>
    </template>
  </div>
</template>
