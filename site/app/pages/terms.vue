<script setup lang="ts">
definePageMeta({ layout: 'public' })
useHead({ title: 'Terms · edo', meta: [{ name: 'robots', content: 'noindex, nofollow' }] })

const sections = [
  {
    heading: 'Your account',
    body: [
      'You need a working e-mail address and you must confirm it. Keep your password and your API keys to yourself: what is done with them counts as done by you. One account is for one person.',
      'You must be old enough to agree to these terms under the law of your country (16 in most of the European Union).',
    ],
  },
  {
    heading: 'Your lessons and notes',
    body: [
      'The lessons your coding agent pushes, your notes, your answers and your conversations with the tutor stay yours. The operator stores and processes them only to show them to you and to run the site. They are not sold, not shared with other users, and not used to train anything.',
      'You are responsible for what you upload. Do not push secrets, other people\'s personal data, or material you have no right to store.',
    ],
  },
  {
    heading: 'AI features and their cost',
    body: [
      'The tutor, AI grading, practice questions and refreshers run on the Claude API key you add in Settings. Anthropic bills that use to your own Anthropic account; the operator is not responsible for those charges. Without a key these features stay off.',
      'Answers from an AI model can be wrong. Check anything that matters.',
    ],
  },
  {
    heading: 'Limits',
    body: ['Each account has limits on projects, lessons, stored data, API keys and messages. Settings shows them under Usage. Uploads over a limit are refused.'],
  },
  {
    heading: 'What is not allowed',
    list: [
      'Trying to read or change another account\'s data, or to get around the limits or the access checks.',
      'Automated sign-ups, or load that is meant to slow the site down.',
      'Storing unlawful content, or using the site to harm others.',
    ],
    body: ['An account that does any of this may be suspended or deleted.'],
  },
  {
    heading: 'Availability',
    body: [
      'The site is provided as it is. There is no promise that it is always reachable, that it has no errors, or that data is never lost. Your lessons also exist in the .edo folders of your own projects: keep those.',
      'The operator may change the site or stop running it. If it is shut down, account holders are told by e-mail beforehand where that is reasonably possible.',
    ],
  },
  {
    heading: 'Ending your account',
    body: ['You can delete your account at any time in Settings, under Delete account. That removes your lessons, progress, chats, API keys and stored Claude key from the site. It cannot be undone.'],
  },
  {
    heading: 'Liability',
    body: [
      'As far as the law allows, the operator is not liable for indirect loss, lost data, or costs that arise from using the site or from not being able to use it. Nothing here limits rights that the law does not allow to be limited, such as mandatory consumer rights.',
      'The law of the country where the operator is established applies, unless mandatory law of your own country says otherwise.',
    ],
  },
  {
    heading: 'Changes to these terms',
    body: ['When these terms change, the date at the top changes. Changes that matter are also announced by e-mail or on the site before they apply. If you do not agree, you can delete your account.'],
  },
]
</script>

<template>
  <LegalPage title="Terms of use" intro="The rules for using this edo site, in plain words." updated="13 December 2026" :sections="sections" />
</template>
