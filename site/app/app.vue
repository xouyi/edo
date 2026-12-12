<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
  <!-- On phones the toasts sit above the bottom bars instead of covering their buttons. -->
  <ElfToaster position="bottom-center" class="max-md:pb-[calc(5rem+env(safe-area-inset-bottom))]" />
</template>
