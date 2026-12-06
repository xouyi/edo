<script setup lang="ts">
const props = withDefaults(defineProps<{ value: number; max: number; size?: number; stroke?: number; label: string }>(), { size: 112, stroke: 10 })
const r = computed(() => (props.size - props.stroke) / 2)
const c = computed(() => 2 * Math.PI * r.value)
const ratio = computed(() => Math.min(1, Math.max(0, props.value / Math.max(1, props.max))))
const done = computed(() => props.value >= props.max)
</script>

<template>
  <div class="relative shrink-0" :style="{ width: `${size}px`, height: `${size}px` }" role="progressbar" :aria-label="label" :aria-valuenow="Math.min(value, max)" aria-valuemin="0" :aria-valuemax="max">
    <svg :width="size" :height="size" :viewBox="`0 0 ${size} ${size}`" class="-rotate-90" aria-hidden="true">
      <circle :cx="size / 2" :cy="size / 2" :r="r" fill="none" :stroke-width="stroke" class="stroke-muted" />
      <circle
        :cx="size / 2" :cy="size / 2" :r="r" fill="none" :stroke-width="stroke" stroke-linecap="round"
        :class="done ? 'stroke-success' : 'stroke-primary'"
        :stroke-dasharray="c" :stroke-dashoffset="c * (1 - ratio)"
        style="transition: stroke-dashoffset 0.7s ease"
      />
    </svg>
    <div class="absolute inset-0 flex flex-col items-center justify-center leading-none">
      <slot />
    </div>
  </div>
</template>
