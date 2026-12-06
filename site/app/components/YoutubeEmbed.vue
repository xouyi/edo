<script setup lang="ts">
import { youtubeId } from '@edo/format'
import { Play } from '@lucide/vue'

const props = defineProps<{ url: string; title: string; channel?: string; why?: string }>()

const id = computed(() => youtubeId(props.url))
const active = ref(false)
</script>

<template>
  <ElfCard v-if="id" as="figure" class="overflow-hidden">
    <div class="aspect-video w-full bg-muted">
      <!-- No thumbnail and no iframe until the learner taps: nothing is requested from YouTube before that. -->
      <iframe
        v-if="active"
        :src="`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`"
        :title="title"
        class="size-full"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowfullscreen
        referrerpolicy="strict-origin-when-cross-origin"
        loading="lazy"
      />
      <button
        v-else
        type="button"
        class="flex size-full flex-col items-center justify-center gap-2 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        :aria-label="`Videoyu oynat: ${title}`"
        @click="active = true"
      >
        <span class="flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground"><Play class="size-6" /></span>
        <span class="text-sm">Oynatmak için dokun</span>
      </button>
    </div>
    <figcaption class="flex flex-col gap-1 p-4">
      <span class="font-medium leading-snug">{{ title }}</span>
      <span v-if="channel" class="text-sm text-muted-foreground">{{ channel }}</span>
      <span v-if="why" class="text-sm">{{ why }}</span>
    </figcaption>
  </ElfCard>
</template>
