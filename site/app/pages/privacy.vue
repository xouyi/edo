<script setup lang="ts">
definePageMeta({ layout: 'public' })
useHead({ title: 'Privacy · edo', meta: [{ name: 'robots', content: 'noindex, nofollow' }] })

const sections = [
  {
    heading: 'What is stored, and why',
    body: ['Only what the site needs to work for you:'],
    list: [
      'Your e-mail address and a hash of your password, to sign you in. The password itself is never stored.',
      'The lessons your coding agent pushes (text, images, video links, small interactive pages), so you can read them.',
      'Your reading progress, quiz answers and review history, to schedule what you see next.',
      'Your notes and feedback on lessons, so your coding agent can pick them up.',
      'Your conversations with the tutor and the images you attach to them.',
      'If you add one: your Claude API key, encrypted. Only its last four characters can be shown back to you.',
      'The names and the last use of your API keys. The keys themselves are stored only as a hash.',
    ],
  },
  {
    heading: 'What is not collected',
    body: ['No analytics, no advertising, no tracking across sites, no profile of you. Your data is not sold and not used to train AI models by the operator.'],
  },
  {
    heading: 'Who else processes data',
    body: ['The site relies on these services. Each receives only what its job needs, and some of them process data outside your country:'],
    list: [
      'Supabase: the database, sign-in and file storage. It holds everything listed above.',
      'The hosting provider that runs the site\'s server: every request passes through it, including your IP address.',
      'The e-mail delivery service (Resend, where the operator uses it): your e-mail address and the confirmation or password-reset message.',
      'Cloudflare Turnstile, when a bot check is shown on a form: your IP address and signals from your browser, to tell people from bots.',
      'Anthropic, only when you use the tutor, AI grading, practice questions or refreshers: the lesson text, your question or answer and attached images are sent with your own API key, under your own agreement with Anthropic.',
      'YouTube, only when you press play on a video in a lesson: nothing is requested from YouTube before that, and the video then plays in YouTube\'s privacy-enhanced player.',
    ],
  },
  {
    heading: 'Cookies and browser storage',
    body: ['The site sets cookies that keep you signed in and one that remembers your theme. Reading preferences and the state of the sidebar are kept in your browser\'s local storage. None of them is used for tracking. Cloudflare may set its own cookie for the bot check.'],
  },
  {
    heading: 'How long it is kept',
    body: [
      'Until you delete it or delete your account. Deleting your account removes your rows and files from the site at once. Copies in the providers\' backups disappear when those backups expire.',
      'Your IP address is used briefly, in memory, to limit repeated requests. Technical logs of the hosting providers are kept for a short time by them.',
    ],
  },
  {
    heading: 'Your rights',
    body: [
      'You can see your data in the site at any time and delete all of it in Settings, under Delete account. Your lessons also exist in the .edo folders of your own projects. For a copy of the rest, a correction, or any other question about your data, write to the operator.',
      'Depending on where you live, you may also have the right to complain to your data protection authority.',
    ],
  },
  {
    heading: 'Security',
    body: ['Connections are encrypted. Every account can read only its own rows; this is enforced in the database, not only in the application. API keys are stored as hashes and Claude keys are encrypted. No system is perfectly safe: if you find a problem, tell the operator.'],
  },
  {
    heading: 'Changes to this notice',
    body: ['When this notice changes, the date at the top changes. Changes that matter are also announced by e-mail or on the site.'],
  },
]
</script>

<template>
  <LegalPage title="Privacy notice" intro="What this edo site does with your data, in plain words." updated="13 December 2026" :sections="sections" />
</template>
