<script setup lang="ts">
const route = useRoute()
const slug = route.params.project as string

interface L {
  slug: string; title: string; summary: string; minutes: number; level: string; kind: string; tags: string[]
  version: number; status: 'unread' | 'reading' | 'done'; scroll: number; updated: boolean; openFeedback: number
}
const { data, error, status } = await useApiFetch<{ project: { slug: string; title: string; description: string }; lessons: L[] }>(`/api/app/projects/${slug}`)
if (error.value?.statusCode === 404) throw createError({ statusCode: 404, statusMessage: 'Proje bulunamadı', fatal: true })
useHead({ title: computed(() => `${data.value?.project.title ?? 'Proje'} · edo`) })

const done = computed(() => data.value?.lessons.filter((l) => l.status === 'done').length ?? 0)
</script>

<template>
  <div class="flex flex-col gap-6">
    <ElfBreadcrumb>
      <ElfBreadcrumbList>
        <ElfBreadcrumbItem><ElfBreadcrumbLink as-child><NuxtLink to="/projects">Projeler</NuxtLink></ElfBreadcrumbLink></ElfBreadcrumbItem>
        <ElfBreadcrumbSeparator />
        <ElfBreadcrumbItem><ElfBreadcrumbPage>{{ data?.project.title }}</ElfBreadcrumbPage></ElfBreadcrumbItem>
      </ElfBreadcrumbList>
    </ElfBreadcrumb>

    <ElfSkeleton v-if="status === 'pending'" class="h-32 w-full" />
    <template v-else-if="data">
      <header class="flex flex-col gap-2">
        <h1 class="text-2xl font-bold">{{ data.project.title }}</h1>
        <p v-if="data.project.description" class="max-w-prose text-muted-foreground">{{ data.project.description }}</p>
        <ElfProgress :model-value="done" :max="Math.max(data.lessons.length, 1)" label="Proje ilerlemesi" class="max-w-md" />
        <p class="text-sm text-muted-foreground">{{ done }} / {{ data.lessons.length }} ders bitti</p>
      </header>
      <PushHelp v-if="!data.lessons.length" title="Bu projede ders yok" description="Dersleri yazıp edo push ile yükle." />
      <div v-else class="grid gap-3 lg:grid-cols-2">
        <LessonRow
          v-for="l in data.lessons"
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
      </div>
    </template>
  </div>
</template>
