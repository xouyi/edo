<script setup lang="ts">
import { BookOpen, Check, Copy, KeyRound, LogOut } from '@lucide/vue'

useHead({ title: 'Settings · edo' })

interface Key { id: string; name: string; prefix: string; createdAt: string; lastUsedAt: string | null; revokedAt: string | null }

const { data, refresh, error } = await useApiFetch<{ keys: Key[] }>('/api/app/keys')
const me = await useApiFetch<{ email: string }>('/api/app/me')

const name = ref('')
const creating = ref(false)
const newKey = ref<string | null>(null)
const showKey = ref(false)
const copied = ref(false)
const keyEl = ref<HTMLElement | null>(null)
const revoking = ref<Key | null>(null)
const confirmOpen = ref(false)

async function create() {
  creating.value = true
  try {
    const r = await api<{ key: string }>('/api/app/keys', { method: 'POST', body: { name: name.value } })
    newKey.value = r.key
    showKey.value = true
    copied.value = false
    name.value = ''
    await refresh()
  } catch (e) {
    toast.error('Could not create the key', { description: errorMessage(e) })
  } finally {
    creating.value = false
  }
}

async function copy() {
  if (!newKey.value) return
  try {
    await navigator.clipboard.writeText(newKey.value)
    copied.value = true
  } catch {
    // No clipboard access (insecure origin, permission denied): select the key so a long press or Ctrl+C copies it.
    if (keyEl.value) getSelection()?.selectAllChildren(keyEl.value)
    toast.warning('Could not copy', { description: 'The key is selected: copy it by hand.' })
  }
}

// The key is dropped from memory right after the dialog closes (a moment later, so the text does not vanish mid close animation).
watch(showKey, (open) => {
  if (!open) setTimeout(() => { if (!showKey.value) newKey.value = null }, 250)
})

const supabase = useSupabaseClient()
async function signOut() {
  await supabase.auth.signOut()
  await navigateTo('/login', { replace: true })
}

async function revoke() {
  const k = revoking.value
  if (!k) return
  try {
    await api(`/api/app/keys/${k.id}/revoke`, { method: 'POST' })
    toast.success('Key revoked', { description: k.name })
    await refresh()
  } catch (e) {
    toast.error('Could not revoke the key', { description: errorMessage(e) })
  }
}
</script>

<template>
  <div class="mx-auto flex max-w-3xl flex-col gap-10">
    <PageHeader title="Settings" :description="me.data.value ? `Signed in as ${me.data.value.email}.` : undefined" />

    <section class="flex flex-col gap-4" aria-labelledby="keys-h">
      <div>
        <h2 id="keys-h" class="text-lg font-semibold">API keys</h2>
        <p class="text-sm text-muted-foreground">
          <code>edo login</code> uses a key to connect to this site. A key is shown once, when you create it; the site only keeps a hash of it.
        </p>
      </div>

      <form class="flex flex-col gap-2" @submit.prevent="create">
        <!-- The hint sits below the row, so the button lines up with the input, not with the hint. -->
        <div class="flex flex-col gap-2 sm:flex-row sm:items-end">
          <ElfField label="Key name" class="flex-1">
            <ElfFieldControl>
              <ElfInput v-model="name" :maxlength="80" autocomplete="off" class="h-9 pointer-coarse:h-11" aria-describedby="key-name-hint" />
            </ElfFieldControl>
          </ElfField>
          <ElfButton type="submit" size="lg" class="min-h-11" :loading="creating" :disabled="!name.trim()">
            <KeyRound />Create key
          </ElfButton>
        </div>
        <p id="key-name-hint" class="text-sm text-muted-foreground">For example: laptop, work computer</p>
      </form>

      <p v-if="error" role="alert" class="text-destructive-text">Could not load keys.</p>
      <div v-else-if="!data" class="flex flex-col gap-2" aria-busy="true"><ElfSkeleton class="h-16 w-full" /><ElfSkeleton class="h-16 w-full" /></div>
      <ElfEmpty v-else-if="!data?.keys.length">
        <ElfEmptyHeader>
          <ElfEmptyMedia variant="icon"><KeyRound /></ElfEmptyMedia>
          <ElfEmptyTitle>No keys yet</ElfEmptyTitle>
          <ElfEmptyDescription>Create a key above, then run <code>edo login</code> in your terminal.</ElfEmptyDescription>
        </ElfEmptyHeader>
      </ElfEmpty>
      <ul v-else class="stagger flex flex-col divide-y border-y">
        <li v-for="k in data.keys" :key="k.id" class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3.5">
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <span class="truncate font-medium">{{ k.name }}</span>
              <ElfBadge v-if="k.revokedAt" variant="destructive">Revoked</ElfBadge>
            </div>
            <p class="text-xs text-muted-foreground">
              <code>{{ k.prefix }}…</code> · created {{ formatDate(k.createdAt) }} ·
              {{ k.lastUsedAt ? `last used ${formatDateTime(k.lastUsedAt)}` : 'never used' }}
            </p>
          </div>
          <ElfButton v-if="!k.revokedAt" variant="ghost" class="-mr-3 min-h-11 text-destructive-text" @click="revoking = k; confirmOpen = true">Revoke</ElfButton>
        </li>
      </ul>
    </section>

    <SettingsAccountSection :email="me.data.value?.email" />

    <SettingsAiSection />

    <SettingsUsageSection />

    <section class="flex flex-col gap-4" aria-labelledby="app-h">
      <h2 id="app-h" class="text-lg font-semibold">This device</h2>
      <div class="flex flex-col divide-y border-y">
        <div class="flex items-center justify-between gap-4 py-3">
          <div><p class="font-medium">Theme</p><p class="text-sm text-muted-foreground">Colours for every page.</p></div>
          <ElfThemeSwitcher class="w-40 [&_button]:pointer-coarse:min-h-11" />
        </div>
        <NuxtLink to="/guide" class="flex min-h-14 items-center gap-4 py-3 transition-colors hover:text-primary">
          <span class="flex items-center gap-3"><BookOpen class="size-5 text-muted-foreground" /><span><span class="block font-medium">Guide</span><span class="block text-sm text-muted-foreground">How lessons, quizzes and review work.</span></span></span>
        </NuxtLink>
        <button type="button" class="flex min-h-14 items-center gap-3 py-3 text-left transition-colors hover:text-primary" @click="signOut">
          <LogOut class="size-5 text-muted-foreground" /><span class="font-medium">Sign out</span>
        </button>
      </div>
    </section>

    <SettingsDeleteAccountSection />

    <ElfDialog v-model:open="showKey">
      <ElfDialogContent>
        <ElfDialogHeader>
          <ElfDialogTitle>Your key is ready</ElfDialogTitle>
          <ElfDialogDescription>Copy it now. You cannot see it again after you close this window.</ElfDialogDescription>
        </ElfDialogHeader>
        <div class="flex items-center gap-2">
          <code ref="keyEl" class="min-w-0 flex-1 select-all break-all rounded-md bg-muted p-3 text-sm">{{ newKey }}</code>
          <ElfButton variant="outline" size="icon" class="size-11" aria-label="Copy key" @click="copy">
            <Check v-if="copied" /><Copy v-else />
          </ElfButton>
        </div>
        <ElfDialogFooter>
          <ElfDialogClose as-child><ElfButton>I copied it</ElfButton></ElfDialogClose>
        </ElfDialogFooter>
      </ElfDialogContent>
    </ElfDialog>

    <ElfAlertDialog v-model:open="confirmOpen">
      <ElfAlertDialogContent>
        <ElfAlertDialogHeader>
          <ElfAlertDialogTitle>Revoke this key?</ElfAlertDialogTitle>
          <ElfAlertDialogDescription>
            Any CLI using “{{ revoking?.name }}” loses access immediately. This cannot be undone.
          </ElfAlertDialogDescription>
        </ElfAlertDialogHeader>
        <ElfAlertDialogFooter>
          <ElfAlertDialogCancel>Cancel</ElfAlertDialogCancel>
          <ElfAlertDialogAction variant="destructive" @click="revoke">Revoke</ElfAlertDialogAction>
        </ElfAlertDialogFooter>
      </ElfAlertDialogContent>
    </ElfAlertDialog>
  </div>
</template>
