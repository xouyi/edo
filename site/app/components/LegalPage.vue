<script setup lang="ts">
import { useSignupOpen } from '~/composables/useSignupOpen'
// Shared frame for the Terms and Privacy pages. The text is a plain baseline that matches what the software does; the
// operator of a deployment is named through EDO_OPERATOR_NAME / EDO_CONTACT_EMAIL and remains responsible for it.
defineProps<{ title: string; intro: string; updated: string; sections: { heading: string; body?: string[]; list?: string[] }[] }>()
const signupOpen = useSignupOpen()
const operator = useOperator()
</script>

<template>
  <article class="mx-auto flex w-full max-w-prose flex-col gap-6 py-6 md:py-12">
    <header class="flex flex-col gap-2">
      <h1 class="text-balance text-3xl font-semibold tracking-tight md:text-4xl">{{ title }}</h1>
      <p class="leading-relaxed text-muted-foreground">{{ intro }}</p>
      <p class="text-sm text-muted-foreground">Last updated {{ updated }}</p>
    </header>
    <section class="flex flex-col gap-2">
      <h2 class="text-xl font-semibold tracking-tight">Who runs this site</h2>
      <p class="leading-relaxed">
        This site is run by {{ operator.name || 'its operator' }}, called "the operator" below. It runs edo, open-source software that anyone
        can host; the operator alone is responsible for this copy of it.
        <template v-if="operator.email">Contact: <a :href="`mailto:${operator.email}`" class="text-primary underline underline-offset-4">{{ operator.email }}</a>.</template>
        <template v-else>To reach the operator, use the address from which this site's e-mails are sent.</template>
      </p>
    </section>
    <section v-for="s in sections" :key="s.heading" class="flex flex-col gap-2">
      <h2 class="text-xl font-semibold tracking-tight">{{ s.heading }}</h2>
      <p v-for="p in s.body" :key="p" class="leading-relaxed">{{ p }}</p>
      <ul v-if="s.list?.length" class="flex list-disc flex-col gap-1.5 pl-5 leading-relaxed">
        <li v-for="f in s.list" :key="f">{{ f }}</li>
      </ul>
    </section>
    <p class="flex flex-wrap gap-x-4">
      <NuxtLink v-if="signupOpen" to="/signup" class="inline-flex min-h-11 items-center text-primary underline underline-offset-4">Back to sign-up</NuxtLink>
      <NuxtLink to="/welcome" class="inline-flex min-h-11 items-center text-primary underline underline-offset-4">Overview</NuxtLink>
    </p>
  </article>
</template>
