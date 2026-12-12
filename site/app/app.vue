<script setup lang="ts">
const viewport = useViewport()
const phone = computed(() => viewport.value === 'phone')
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
  <!-- On phones the toasts drop in at the top, so they never cover the bottom bars or the chat composer. -->
  <ElfToaster :position="phone ? 'top-center' : 'bottom-center'" class="max-md:pt-[env(safe-area-inset-top)]" />
</template>
