<script setup lang="ts">
import { SearchX, TriangleAlert } from '@lucide/vue'
import type { NuxtError } from '#app'

const props = defineProps<{ error: NuxtError }>()
const notFound = computed(() => props.error.statusCode === 404)
const title = computed(() => (notFound.value ? 'Not found' : 'Something went wrong'))
// Never show a stack or server detail: only what the page itself said on purpose.
const message = computed(() => (notFound.value ? props.error.statusMessage || 'This page does not exist.' : 'Reload the page. If it keeps happening, check the server log.'))
useHead({ title: computed(() => `${title.value} · edo`), meta: [{ name: 'robots', content: 'noindex, nofollow' }] })
// A signed-out visitor (for example on /signup when sign-up is closed) has no Today: "/" sends them to the overview.
const user = useSupabaseUser()
const homeLabel = computed(() => (user.value ? 'Back to Today' : 'Back to the overview'))
const home = () => clearError({ redirect: '/' })
</script>

<template>
  <div class="grid min-h-svh place-items-center px-4 py-10">
    <ElfEmpty class="max-w-md">
      <ElfEmptyHeader>
        <ElfEmptyMedia variant="icon"><SearchX v-if="notFound" /><TriangleAlert v-else /></ElfEmptyMedia>
        <ElfEmptyTitle>{{ title }}</ElfEmptyTitle>
        <ElfEmptyDescription>{{ message }}</ElfEmptyDescription>
      </ElfEmptyHeader>
      <div class="flex flex-col gap-2 sm:flex-row">
        <ElfButton class="min-h-11" @click="home">{{ homeLabel }}</ElfButton>
        <ElfButton v-if="!notFound" variant="outline" class="min-h-11" @click="() => reloadNuxtApp()">Reload</ElfButton>
      </div>
    </ElfEmpty>
  </div>
</template>
