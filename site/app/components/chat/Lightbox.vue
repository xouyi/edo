<script setup lang="ts">
// Full-size view of an attached image.
const url = defineModel<string>('url', { default: '' })
const open = computed({ get: () => !!url.value, set: (v) => { if (!v) url.value = '' } })
</script>

<template>
  <ElfDialog v-model:open="open">
    <ElfDialogContent class="max-w-[min(96vw,56rem)] gap-3 p-3">
      <ElfDialogHeader class="sr-only">
        <ElfDialogTitle>Attached image</ElfDialogTitle>
        <ElfDialogDescription>Full-size view of the image you attached.</ElfDialogDescription>
      </ElfDialogHeader>
      <img v-if="url" :src="url" alt="Attached image, full size" class="mx-auto max-h-[78dvh] w-auto max-w-full rounded-md object-contain">
    </ElfDialogContent>
  </ElfDialog>
</template>
