<script setup lang="ts">
// Fades its content in once when it scrolls into view. Without script, or with reduced motion, it is simply there.
const props = withDefaults(defineProps<{ delay?: number; as?: string }>(), { delay: 0, as: 'div' })
const el = ref<HTMLElement>()
const armed = ref(false)
const shown = ref(false)

onMounted(() => {
  const node = el.value
  // A hidden page does not run transitions: leave the content visible instead of waiting for an animation.
  if (!node || document.visibilityState !== 'visible' || matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return
  // Already on screen when the page loads: leave it alone, so nothing flashes.
  if (node.getBoundingClientRect().top < window.innerHeight * 0.92) return
  armed.value = true
  const io = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        shown.value = true
        io.disconnect()
      }
    },
    { rootMargin: '0px 0px -8% 0px' },
  )
  io.observe(node)
  onBeforeUnmount(() => io.disconnect())
})
</script>

<template>
  <component :is="props.as" ref="el" class="lp-reveal" :data-armed="armed" :data-in="shown" :style="{ '--lp-delay': `${props.delay}ms` }">
    <slot />
  </component>
</template>
