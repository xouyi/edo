<script setup lang="ts">
import { RotateCcw } from '@lucide/vue'

useHead({ title: 'Bugün · edo' })

interface Item {
  project: { slug: string; title: string }
  lesson: { slug: string; title: string; summary: string; minutes: number; level: string; kind: string; tags: string[]; version: number }
  status: 'unread' | 'reading' | 'done'
  scroll: number
  openFeedback: number
}
interface Today {
  goalMinutes: number
  inProgress: Item[]
  unread: Item[]
  updated: Item[]
  totals: { lessons: number; done: number }
}

const { data, error, status } = await useApiFetch<Today>('/api/app/today')

const { summary: review, refresh: refreshReview } = useReviewSummary()
onMounted(refreshReview)
// One minute per question, only for the cards a session will actually show.
const reviewDue = computed(() => Math.min(review.value?.due ?? 0, review.value?.perSession ?? 20))
const reviewMinutes = computed(() => reviewDue.value)

const queue = computed(() => {
  let sum = reviewMinutes.value
  return [...(data.value?.inProgress ?? []), ...(data.value?.unread ?? [])].map((i) => {
    sum += i.lesson.minutes
    return { ...i, total: sum, beyondGoal: sum - i.lesson.minutes >= (data.value?.goalMinutes ?? 60) }
  })
})
const planned = computed(() => Math.min(queue.value.at(-1)?.total ?? reviewMinutes.value, data.value?.goalMinutes ?? 60))
const today = new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })
const href = (i: Item) => `/projects/${i.project.slug}/${i.lesson.slug}`
</script>

<template>
  <div class="flex flex-col gap-6">
    <header class="flex flex-col gap-3">
      <div>
        <p class="text-sm capitalize text-muted-foreground">{{ today }}</p>
        <h1 class="text-2xl font-bold">Bugün</h1>
      </div>
      <div v-if="data && (queue.length || reviewDue)" class="flex flex-col gap-1.5">
        <div class="flex justify-between text-sm">
          <span>Bugünkü plan</span>
          <span class="text-muted-foreground">{{ planned }} / {{ data.goalMinutes }} dk hedef</span>
        </div>
        <ElfProgress :model-value="planned" :max="data.goalMinutes" label="Günlük okuma hedefi" />
      </div>
    </header>

    <ElfSkeleton v-if="status === 'pending'" class="h-32 w-full" />
    <ElfAlert v-else-if="error" variant="destructive">
      <ElfAlertTitle>Yüklenemedi</ElfAlertTitle>
      <ElfAlertDescription>Dersler getirilirken bir hata oluştu. Sayfayı yenile.</ElfAlertDescription>
    </ElfAlert>

    <template v-else-if="data">
      <PushHelp
        v-if="data.totals.lessons === 0"
        title="Henüz ders yok"
        description="Bir kodlama ajanı .edo/ klasörüne ders yazdığında, edo push ile buraya yüklenir."
      />

      <template v-else>
        <section v-if="reviewDue" id="review-queue" aria-labelledby="review-h">
          <ElfCard>
            <ElfCardContent class="flex flex-wrap items-center justify-between gap-3 py-4">
              <div class="flex min-w-0 items-center gap-3">
                <RotateCcw class="size-5 shrink-0 text-primary" />
                <div>
                  <h2 id="review-h" class="font-semibold">Bugün tekrar: {{ reviewDue }} soru</h2>
                  <p class="text-sm text-muted-foreground">Yaklaşık {{ reviewMinutes }} dk · günlük hedefe dahil</p>
                </div>
              </div>
              <ElfButton as-child><NuxtLink to="/review">Tekrara başla</NuxtLink></ElfButton>
            </ElfCardContent>
          </ElfCard>
        </section>

        <section v-if="queue.length" aria-labelledby="queue-h" class="flex flex-col gap-3">
          <h2 id="queue-h" class="text-lg font-semibold">Okuma sırası</h2>
          <div class="grid gap-3 lg:grid-cols-2">
            <LessonRow
              v-for="i in queue"
              :key="i.project.slug + i.lesson.slug"
              :to="href(i)"
              :title="i.lesson.title"
              :summary="i.lesson.summary"
              :minutes="i.lesson.minutes"
              :level="i.lesson.level"
              :kind="i.lesson.kind"
              :tags="i.lesson.tags"
              :version="i.lesson.version"
              :status="i.status"
              :scroll="i.scroll"
              :open-feedback="i.openFeedback"
              :project="i.project.title"
              :total="i.total"
              :dim="i.beyondGoal"
            />
          </div>
        </section>
        <p v-else class="text-sm text-muted-foreground">Okunacak ders kalmadı. Yeni dersler için ajanından iste.</p>

        <section v-if="data.updated.length" aria-labelledby="upd-h" class="flex flex-col gap-3">
          <h2 id="upd-h" class="text-lg font-semibold">Güncellendi</h2>
          <p class="-mt-2 text-sm text-muted-foreground">Bitirdiğin bu derslerin yeni bir sürümü var.</p>
          <div class="grid gap-3 lg:grid-cols-2">
            <LessonRow
              v-for="i in data.updated"
              :key="i.project.slug + i.lesson.slug"
              :to="href(i)"
              :title="i.lesson.title"
              :summary="i.lesson.summary"
              :minutes="i.lesson.minutes"
              :version="i.lesson.version"
              :status="i.status"
              :project="i.project.title"
              updated
            />
          </div>
        </section>
      </template>
    </template>
  </div>
</template>
