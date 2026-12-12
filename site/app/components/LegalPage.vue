<script setup lang="ts">
import { useSignupOpen } from '~/composables/useSignupOpen'
// Shared frame for the placeholder Terms and Privacy pages. The text is NOT legal advice and not a policy: it is a
// checklist the operator of the site must replace before opening sign-ups.
defineProps<{ title: string; intro: string; sections: { heading: string; todo: string; facts?: string[] }[] }>()
const signupOpen = useSignupOpen()
</script>

<template>
  <article class="mx-auto flex w-full max-w-prose flex-col gap-6 py-6 md:py-12">
    <ElfAlert variant="warning" role="alert">
      <ElfAlertTitle>Placeholder text: the site operator must replace this page</ElfAlertTitle>
      <ElfAlertDescription>
        Nobody has written this page yet. It only lists what a real {{ title.toLowerCase() }} should cover. Do not rely on it as a
        statement of anyone's rights or duties.
      </ElfAlertDescription>
    </ElfAlert>
    <header class="flex flex-col gap-2">
      <h1 class="text-balance text-3xl font-semibold tracking-tight md:text-4xl">{{ title }}</h1>
      <p class="leading-relaxed text-muted-foreground">{{ intro }}</p>
    </header>
    <section v-for="s in sections" :key="s.heading" class="flex flex-col gap-2">
      <h2 class="text-xl font-semibold tracking-tight">{{ s.heading }}</h2>
      <p class="leading-relaxed text-muted-foreground">[To write: {{ s.todo }}]</p>
      <ul v-if="s.facts?.length" class="flex list-disc flex-col gap-1 pl-5 leading-relaxed">
        <li v-for="f in s.facts" :key="f">{{ f }}</li>
      </ul>
    </section>
    <p class="flex flex-wrap gap-x-4">
      <NuxtLink to="/signup" v-if="signupOpen" class="inline-flex min-h-11 items-center text-primary underline underline-offset-4">Back to sign-up</NuxtLink>
      <NuxtLink to="/welcome" class="inline-flex min-h-11 items-center text-primary underline underline-offset-4">Overview</NuxtLink>
    </p>
  </article>
</template>

