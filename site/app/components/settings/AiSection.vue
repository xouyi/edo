<script setup lang="ts">
import { CircleCheck, CircleX, KeyRound } from '@lucide/vue'

// Settings -> AI: the account's own Claude API key. The browser only ever sees the last four characters.
interface Status { hasKey: boolean; last4: string | null; addedAt: string | null; unreadable: boolean; canStore: boolean; needsUpdate?: boolean; owner: boolean; serverKey: boolean }
const { data, refresh, error: loadError } = await useApiFetch<Status>('/api/app/account/ai-key')

const key = ref('')
const saving = ref(false)
const saveError = ref('')
const editing = ref(false)
const testing = ref(false)
const test = ref<{ ok: boolean; message: string } | null>(null)
const removing = ref(false)
const confirmOpen = ref(false)

const showForm = computed(() => !data.value?.needsUpdate && (!data.value?.hasKey || editing.value))

async function save() {
  saveError.value = ''
  test.value = null
  saving.value = true
  try {
    await api('/api/app/account/ai-key', { method: 'PUT', body: { key: key.value.trim() } })
    key.value = ''
    editing.value = false
    await refresh()
    toast.success('Key saved', { description: 'AI features are on for your account.' })
  } catch (e) {
    saveError.value = errorMessage(e, 'Could not save the key. Try again in a moment.')
  } finally {
    saving.value = false
  }
}

async function runTest() {
  test.value = null
  testing.value = true
  try {
    test.value = await api<{ ok: boolean; message: string }>('/api/app/account/ai-key/test', { method: 'POST' })
  } catch (e) {
    test.value = { ok: false, message: errorMessage(e, 'Could not run the test.') }
  } finally {
    testing.value = false
  }
}

async function remove() {
  removing.value = true
  try {
    await api('/api/app/account/ai-key', { method: 'DELETE' })
    test.value = null
    await refresh()
    toast.success('Key removed')
  } catch (e) {
    toast.error('Could not remove the key', { description: errorMessage(e) })
  } finally {
    removing.value = false
  }
}
</script>

<template>
  <section class="flex flex-col gap-4" aria-labelledby="ai-h">
    <div>
      <h2 id="ai-h" class="text-lg font-semibold">AI</h2>
      <p class="text-sm text-muted-foreground">
        The tutor, AI grading, practice questions and lesson refreshers run on a Claude API key. Every account uses its own key, so the
        usage is billed to <em>your</em> Anthropic account, not to this site. The key is stored encrypted and never shown again.
      </p>
    </div>

    <p v-if="loadError" role="alert" class="text-destructive-text">Could not load the AI settings.</p>
    <ElfSkeleton v-else-if="!data" class="h-24 w-full" aria-busy="true" />
    <template v-else>
      <ElfAlert v-if="data.owner" variant="info">
        <ElfAlertTitle>Owner account</ElfAlertTitle>
        <ElfAlertDescription>
          <template v-if="data.serverKey">The site's own Claude key is used for your account, unless you add one of your own here.</template>
          <template v-else>No site-wide Claude key is set, so your account needs one of its own.</template>
        </ElfAlertDescription>
      </ElfAlert>

      <ElfAlert v-if="data.needsUpdate" variant="warning">
        <ElfAlertTitle>The database needs an update</ElfAlertTitle>
        <ElfAlertDescription>Personal keys are stored in a table this site does not have yet. The site operator has to run <code>edo site setup</code>, then reload this page.</ElfAlertDescription>
      </ElfAlert>
      <ElfAlert v-else-if="!data.canStore" variant="warning">
        <ElfAlertTitle>Keys cannot be saved yet</ElfAlertTitle>
        <ElfAlertDescription>The site operator has to set <code>EDO_SECRET</code> on the server first.</ElfAlertDescription>
      </ElfAlert>

      <ElfAlert v-if="data.unreadable" variant="warning">
        <ElfAlertTitle>The stored key cannot be read</ElfAlertTitle>
        <ElfAlertDescription>It was saved under a different server secret. Add the key again.</ElfAlertDescription>
      </ElfAlert>

      <div v-if="data.hasKey" class="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-y py-3.5">
        <div class="min-w-0">
          <p class="flex items-center gap-2 font-medium"><KeyRound class="size-4 text-muted-foreground" />Key ending …{{ data.last4 }}</p>
          <p class="text-xs text-muted-foreground">Added {{ data.addedAt ? formatDateTime(data.addedAt) : 'earlier' }}</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <ElfButton variant="outline" class="min-h-11" :loading="testing" @click="runTest">Test key</ElfButton>
          <ElfButton variant="outline" class="min-h-11" @click="editing = !editing; saveError = ''">{{ editing ? 'Cancel' : 'Replace' }}</ElfButton>
          <ElfButton variant="ghost" class="min-h-11 text-destructive-text" @click="confirmOpen = true">Remove</ElfButton>
        </div>
      </div>
      <p v-if="test" role="status" class="flex items-start gap-2 text-sm" :class="test.ok ? 'text-success-text' : 'text-destructive-text'">
        <CircleCheck v-if="test.ok" class="mt-0.5 size-4 shrink-0" /><CircleX v-else class="mt-0.5 size-4 shrink-0" />{{ test.message }}
      </p>

      <form v-if="showForm" class="flex max-w-md flex-col gap-3" novalidate @submit.prevent="save">
        <ElfField :label="data.hasKey ? 'New Claude API key' : 'Claude API key'" required>
          <ElfFieldControl>
            <ElfInput
              v-model="key"
              type="password"
              name="claude-api-key"
              autocomplete="off"
              autocapitalize="none"
              autocorrect="off"
              spellcheck="false"
              placeholder="sk-ant-…"
              class="h-11"
              aria-describedby="ai-key-hint"
            />
          </ElfFieldControl>
        </ElfField>
        <p id="ai-key-hint" class="text-sm text-muted-foreground">
          Create one in the
          <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener noreferrer" class="text-primary underline underline-offset-4">Anthropic Console</a>.
          Before saving, the site checks it with a call that costs nothing.
        </p>
        <p v-if="saveError" role="alert" class="text-sm text-destructive-text">{{ saveError }}</p>
        <div><ElfButton type="submit" size="lg" class="min-h-11" :loading="saving" :disabled="!key.trim() || !data.canStore">{{ data.hasKey ? 'Replace key' : 'Save key' }}</ElfButton></div>
      </form>
    </template>

    <ElfAlertDialog v-model:open="confirmOpen">
      <ElfAlertDialogContent>
        <ElfAlertDialogHeader>
          <ElfAlertDialogTitle>Remove your Claude key?</ElfAlertDialogTitle>
          <ElfAlertDialogDescription>
            {{ data?.owner && data?.serverKey ? 'Your account falls back to the site\'s own key.' : 'The tutor, AI grading and practice questions switch off until you add a key again.' }}
          </ElfAlertDialogDescription>
        </ElfAlertDialogHeader>
        <ElfAlertDialogFooter>
          <ElfAlertDialogCancel>Cancel</ElfAlertDialogCancel>
          <ElfAlertDialogAction variant="destructive" :disabled="removing" @click="remove">Remove key</ElfAlertDialogAction>
        </ElfAlertDialogFooter>
      </ElfAlertDialogContent>
    </ElfAlertDialog>
  </section>
</template>
