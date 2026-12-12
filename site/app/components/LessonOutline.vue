<script setup lang="ts">
import type { OutlineItem } from '~/composables/useOutline'

defineProps<{ items: OutlineItem[]; active: string }>()
const emit = defineEmits<{ go: [id: string] }>()
</script>

<template>
  <nav aria-label="On this page">
    <ol class="flex flex-col border-l">
      <li v-for="h in items" :key="h.id">
        <a
          :href="`#${h.id}`"
          class="-ml-px flex border-l-2 py-1.5 pr-2 pointer-coarse:min-h-11 pointer-coarse:items-center text-sm leading-snug transition-colors hover:text-foreground"
          :class="[h.level === 3 ? 'pl-6 text-[0.8125rem]' : 'pl-3', active === h.id ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground']"
          :aria-current="active === h.id ? 'location' : undefined"
          @click.prevent="emit('go', h.id)"
        >{{ h.text }}</a>
      </li>
    </ol>
  </nav>
</template>
