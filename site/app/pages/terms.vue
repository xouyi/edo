<script setup lang="ts">
definePageMeta({ layout: 'public' })
useHead({ title: 'Terms · edo', meta: [{ name: 'robots', content: 'noindex, nofollow' }] })

const sections = [
  { heading: 'Who runs this site', todo: 'the name and contact address of the person or organisation that operates this edo site.' },
  { heading: 'Who may use it', todo: 'who may create an account (age, region, purpose) and what happens to accounts that break the rules.' },
  {
    heading: 'Your lessons and notes',
    todo: 'who owns the lessons and notes stored here and what the operator may do with them (for example nothing beyond running the site).',
    facts: ['Lessons arrive from the edo command line tool on your computer. Each account only sees its own lessons.'],
  },
  {
    heading: 'Your Claude API key and costs',
    todo: 'that every account pays for its own AI use and that the operator is not responsible for charges on your Anthropic account.',
    facts: ['The tutor, AI grading and practice questions run on the Claude API key you add in Settings. Without a key they stay off.'],
  },
  { heading: 'Acceptable use', todo: 'what is not allowed (abuse, attempts to read other accounts, automated sign-ups, unlawful content).' },
  { heading: 'Availability and changes', todo: 'whether the site comes with any promise of uptime, backups or support, and how changes to these terms are announced.' },
  { heading: 'Ending your account', todo: 'how an account can be closed and what happens to its data afterwards.' },
  { heading: 'Liability and governing law', todo: 'the limits of the operator\'s liability and which law applies. Have a lawyer write this part.' },
]
</script>

<template>
  <LegalPage title="Terms of use" intro="The rules for using this edo site." :sections="sections" />
</template>
