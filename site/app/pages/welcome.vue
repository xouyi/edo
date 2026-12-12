<script setup lang="ts">
import { useSignupOpen } from '~/composables/useSignupOpen'
import { ArrowRight, FolderGit2, KeyRound, ShieldCheck, Lock } from '@lucide/vue'

// Public page: static text and pictures only. It must not call any data API.
definePageMeta({ layout: 'public' })

const title = 'edo: lessons about the code your AI agent wrote'
const description =
  'edo has your coding agent write short lessons about your own code. Read them on a private site, mark what is unclear, and the agent rewrites them.'
const origin = useRequestURL().origin
useHead({
  title,
  meta: [
    { name: 'description', content: description },
    { name: 'robots', content: 'index, follow' },
    { property: 'og:type', content: 'website' },
    { property: 'og:site_name', content: 'edo' },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description },
    { property: 'og:image', content: `${origin}/og.png` },
    { property: 'og:image:width', content: '1200' },
    { property: 'og:image:height', content: '630' },
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: title },
    { name: 'twitter:description', content: description },
  ],
  link: [{ rel: 'canonical', href: `${origin}/welcome` }],
})

// In `open` mode (EDO_SIGNUP=open) the landing page offers an account; in `closed` mode nothing here changes.
const signupOpen = useSignupOpen().value

const agents = [
  { name: 'Claude Code', where: '.claude/skills and CLAUDE.md' },
  { name: 'Codex', where: '.agents/skills and AGENTS.md' },
  { name: 'Antigravity', where: '.agents/skills and AGENTS.md' },
]

const glance = [
  { title: 'Plain markdown in your repo', text: 'Lessons live in .edo/lessons/ next to your code. Delete the site and you still have them.' },
  { title: 'Works with your agent', text: 'Claude Code, Codex and Antigravity get the skills they need from one command.' },
  { title: 'Private, self-hosted', text: signupOpen ? 'Your lessons are private to your account. Nothing is readable without signing in.' : 'One owner, no sign-up. Nothing is readable without signing in.' },
]

const yours = [
  { icon: FolderGit2, title: 'Lessons live in your repo', text: 'They are plain markdown in .edo/lessons/, next to your code. Delete the site and you still have them.' },
  { icon: Lock, title: 'The site is yours and private', text: signupOpen ? 'You can host it yourself. Each account sees only its own lessons, nothing readable without signing in.' : 'You host it. One owner, no sign-up, nothing readable without signing in.' },
  { icon: ShieldCheck, title: 'Secrets stay home', text: 'The CLI scans a lesson before it leaves your machine and refuses to upload anything that looks like a key or a password.' },
  { icon: KeyRound, title: 'Your own Claude API key', text: 'The tutor, AI grading and practice questions run on your key, from the server. It never reaches the browser.' },
]
</script>

<template>
  <div class="relative">
    <div class="lp-glow" aria-hidden="true" />

    <!-- Hero -->
    <section class="grid grid-cols-1 items-center gap-12 pb-20 pt-6 md:grid-cols-2 md:gap-10 md:pb-16 md:pt-12 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-x-16 lg:gap-y-14 xl:pb-20" aria-labelledby="hero-h">
      <div class="flex flex-col items-start gap-6">
        <p class="rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">For people who build with AI coding agents</p>
        <h1 id="hero-h" class="text-balance text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl xl:text-7xl">
          You shipped it with an agent. Now understand it.
        </h1>
        <p class="max-w-prose text-lg leading-relaxed text-muted-foreground text-pretty">
          edo makes your coding agent write short lessons about your own code. You read them on your phone, mark what is unclear, and the
          agent rewrites it.
        </p>
        <div class="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <ElfButton as-child size="lg" class="h-12 px-6">
            <NuxtLink to="/guide">How it works<ArrowRight /></NuxtLink>
          </ElfButton>
          <ElfButton as-child size="lg" variant="outline" class="h-12 px-6">
            <NuxtLink :to="signupOpen ? '/signup' : '/login'">{{ signupOpen ? 'Create an account' : 'Sign in' }}</NuxtLink>
          </ElfButton>
        </div>
      </div>
      <div class="flex justify-center md:justify-end lg:row-span-1">
        <LandingPhone />
      </div>
      <!-- Wide screens only: the facts that matter, under the hero, so the phone is not the only thing with weight. -->
      <ul class="hidden border-t pt-8 lg:col-span-2 lg:grid lg:grid-cols-3 lg:gap-10" aria-label="At a glance">
        <li v-for="f in glance" :key="f.title" class="flex flex-col gap-1">
          <p class="font-semibold">{{ f.title }}</p>
          <p class="text-sm leading-relaxed text-muted-foreground">{{ f.text }}</p>
        </li>
      </ul>
    </section>

    <!-- The loop -->
    <section class="border-t pb-20 pt-16 md:pb-16 md:pt-16 xl:pb-20 xl:pt-20" aria-labelledby="loop-h">
      <LandingReveal class="mb-10 flex max-w-2xl flex-col gap-3 md:mb-14">
        <p class="text-sm font-medium text-primary">The loop</p>
        <h2 id="loop-h" class="text-balance text-3xl font-semibold tracking-tight md:text-4xl">The gap closes because feedback goes back to the agent.</h2>
        <p class="leading-relaxed text-muted-foreground">
          Most tools stop at an explanation. edo keeps going: what you did not understand becomes a change to the lesson.
        </p>
      </LandingReveal>
      <LandingReveal :delay="80"><LandingLoop /></LandingReveal>
    </section>

    <!-- Features -->
    <section class="border-t pb-20 pt-16 md:pb-16 md:pt-16 xl:pb-20 xl:pt-20" aria-labelledby="features-h">
      <h2 id="features-h" class="sr-only">What it does</h2>
      <LandingFeatures />
    </section>

    <!-- Agents -->
    <section class="border-t pb-20 pt-16 md:pb-16 md:pt-16 xl:pb-20 xl:pt-20" aria-labelledby="agents-h">
      <LandingReveal class="flex flex-col gap-8">
        <div class="flex max-w-2xl flex-col gap-3">
          <p class="text-sm font-medium text-primary">Works with your agent</p>
          <h2 id="agents-h" class="text-balance text-3xl font-semibold tracking-tight md:text-4xl">Your agent already knows how to write. edo teaches it what a good lesson is.</h2>
          <p class="leading-relaxed text-muted-foreground">
            <code class="rounded bg-muted px-1.5 py-0.5 text-[0.9em]">edo init</code> installs the skills where each agent looks for them, and adds a short note to its instructions file.
          </p>
        </div>
        <ul class="grid gap-3 md:grid-cols-3">
          <li v-for="a in agents" :key="a.name" class="lp-frame flex flex-col gap-1.5 p-5">
            <p class="text-lg font-semibold">{{ a.name }}</p>
            <p class="text-sm text-muted-foreground"><code class="break-words">{{ a.where }}</code></p>
          </li>
        </ul>
      </LandingReveal>
    </section>

    <!-- Yours -->
    <section class="border-t pb-20 pt-16 md:pb-16 md:pt-16 xl:pb-20 xl:pt-20" aria-labelledby="yours-h">
      <LandingReveal class="flex flex-col gap-10">
        <div class="flex max-w-2xl flex-col gap-3">
          <p class="text-sm font-medium text-primary">Yours</p>
          <h2 id="yours-h" class="text-balance text-3xl font-semibold tracking-tight md:text-4xl">{{ signupOpen ? 'Self-hosted, private to each account, nothing to hand over.' : 'Self-hosted, single owner, nothing to hand over.' }}</h2>
        </div>
        <ul class="grid gap-x-10 gap-y-8 sm:grid-cols-2">
          <li v-for="y in yours" :key="y.title" class="flex gap-4">
            <span class="flex size-10 shrink-0 items-center justify-center rounded-lg border bg-card text-primary"><component :is="y.icon" class="size-5" /></span>
            <div class="flex flex-col gap-1">
              <h3 class="font-semibold">{{ y.title }}</h3>
              <p class="text-sm leading-relaxed text-muted-foreground">{{ y.text }}</p>
            </div>
          </li>
        </ul>
      </LandingReveal>
    </section>

    <!-- Closing -->
    <LandingReveal as="section" class="lp-frame flex flex-col items-start gap-5 px-6 py-10 md:items-center md:px-12 md:py-16 md:text-center" aria-labelledby="cta-h">
      <h2 id="cta-h" class="max-w-2xl text-balance text-3xl font-semibold tracking-tight md:text-4xl">Start with one thing you did not understand.</h2>
      <p class="max-w-xl leading-relaxed text-muted-foreground">
        The guide takes five minutes: set up the CLI, add edo to a project, and get your first lesson. {{ signupOpen ? 'You can create an account here, or run the' : 'There is no sign-up. You run the' }}
        site yourself.
      </p>
      <div class="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
        <ElfButton as-child size="lg" class="h-12 px-6"><NuxtLink to="/guide">Read the guide<ArrowRight /></NuxtLink></ElfButton>
        <ElfButton as-child size="lg" variant="outline" class="h-12 px-6"><NuxtLink :to="signupOpen ? '/signup' : '/login'">{{ signupOpen ? 'Create an account' : 'Sign in' }}</NuxtLink></ElfButton>
      </div>
    </LandingReveal>
  </div>
</template>
