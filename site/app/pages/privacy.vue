<script setup lang="ts">
definePageMeta({ layout: 'public' })
useHead({ title: 'Privacy · edo', meta: [{ name: 'robots', content: 'noindex, nofollow' }] })

const sections = [
  { heading: 'Who is responsible', todo: 'the name and contact address of the operator, and a contact for privacy questions.' },
  {
    heading: 'What is stored',
    todo: 'every kind of data kept about an account, why it is kept, and for how long.',
    facts: [
      'Your e-mail address and a hash of your password (kept by the sign-in service, Supabase).',
      'The lessons your coding agent pushes, your reading progress, quiz answers, review history and notes.',
      'Your conversations with the tutor, and images you attach to them.',
      'If you add one: your Claude API key, stored encrypted. Only its last four characters can be shown back to you.',
    ],
  },
  {
    heading: 'Who else receives data',
    todo: 'the services that process data for this site and where they are located.',
    facts: [
      'The sign-in and database service (Supabase) and the hosting provider.',
      'Anthropic receives the text of a lesson and your question when you use the tutor, AI grading or practice questions, using your own API key.',
    ],
  },
  { heading: 'Cookies', todo: 'which cookies are set. The site uses cookies to keep you signed in and to remember your theme.' },
  { heading: 'Your rights', todo: 'how to see, correct, export or delete your data, and how long a request takes.' },
  { heading: 'Security', todo: 'how the operator protects the data, and what to do if a problem is found.' },
  { heading: 'Changes to this notice', todo: 'how changes are announced.' },
]
</script>

<template>
  <LegalPage title="Privacy notice" intro="What this edo site does with your data." :sections="sections" />
</template>
