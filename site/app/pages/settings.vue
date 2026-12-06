<script setup lang="ts">
import { Check, Copy, KeyRound } from '@lucide/vue'

useHead({ title: 'Ayarlar · edo' })

interface Key { id: string; name: string; prefix: string; createdAt: string; lastUsedAt: string | null; revokedAt: string | null }

const { data, refresh, error } = await useApiFetch<{ keys: Key[] }>('/api/app/keys')
const me = await useApiFetch<{ email: string }>('/api/app/me')

const name = ref('')
const creating = ref(false)
const newKey = ref<string | null>(null)
const showKey = ref(false)
const copied = ref(false)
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
    toast.error('Anahtar oluşturulamadı', { description: errorMessage(e) })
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
    toast.warning('Kopyalanamadı', { description: 'Anahtarı elle seçip kopyala.' })
  }
}

// The key is dropped from memory as soon as the dialog closes: it cannot be shown again.
watch(showKey, (open) => {
  if (!open) newKey.value = null
})

async function revoke() {
  const k = revoking.value
  if (!k) return
  try {
    await api(`/api/app/keys/${k.id}/revoke`, { method: 'POST' })
    toast.success('Anahtar iptal edildi', { description: k.name })
    await refresh()
  } catch (e) {
    toast.error('İptal edilemedi', { description: errorMessage(e) })
  }
}
</script>

<template>
  <div class="flex max-w-3xl flex-col gap-8">
    <header>
      <h1 class="text-2xl font-bold">Ayarlar</h1>
      <p v-if="me.data.value" class="text-sm text-muted-foreground">{{ me.data.value.email }} olarak giriş yaptın.</p>
    </header>

    <section class="flex flex-col gap-4" aria-labelledby="keys-h">
      <div>
        <h2 id="keys-h" class="text-lg font-semibold">API anahtarları</h2>
        <p class="text-sm text-muted-foreground">
          <code>edo login</code> komutu bu anahtarla siteye bağlanır. Anahtar yalnızca oluşturulurken bir kez gösterilir; sitede yalnızca özeti saklanır.
        </p>
      </div>

      <form class="flex flex-col gap-2 sm:flex-row sm:items-end" @submit.prevent="create">
        <ElfField label="Anahtar adı" description="Örn. dizüstü, iş bilgisayarı" class="flex-1">
          <ElfFieldControl>
            <ElfInput v-model="name" :maxlength="80" autocomplete="off" />
          </ElfFieldControl>
        </ElfField>
        <ElfButton type="submit" :loading="creating" :disabled="!name.trim()">
          <KeyRound />Anahtar oluştur
        </ElfButton>
      </form>

      <p v-if="error" role="alert" class="text-destructive-text">Anahtarlar yüklenemedi.</p>
      <ElfEmpty v-else-if="!data?.keys.length">
        <ElfEmptyHeader>
          <ElfEmptyMedia variant="icon"><KeyRound /></ElfEmptyMedia>
          <ElfEmptyTitle>Henüz anahtar yok</ElfEmptyTitle>
          <ElfEmptyDescription>CLI'ı bağlamak için yukarıdan bir anahtar oluştur, sonra terminalde <code>edo login</code> çalıştır.</ElfEmptyDescription>
        </ElfEmptyHeader>
      </ElfEmpty>
      <ul v-else class="flex flex-col gap-2">
        <li v-for="k in data.keys" :key="k.id">
          <ElfCard>
            <ElfCardContent class="flex flex-wrap items-center justify-between gap-3 py-3">
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <span class="truncate font-medium">{{ k.name }}</span>
                  <ElfBadge v-if="k.revokedAt" variant="destructive">İptal edildi</ElfBadge>
                </div>
                <p class="text-xs text-muted-foreground">
                  <code>{{ k.prefix }}…</code> · oluşturuldu {{ formatDate(k.createdAt) }} ·
                  {{ k.lastUsedAt ? `son kullanım ${formatDateTime(k.lastUsedAt)}` : 'hiç kullanılmadı' }}
                </p>
              </div>
              <ElfButton v-if="!k.revokedAt" variant="outline" size="sm" @click="revoking = k; confirmOpen = true">İptal et</ElfButton>
            </ElfCardContent>
          </ElfCard>
        </li>
      </ul>
    </section>

    <ElfDialog v-model:open="showKey">
      <ElfDialogContent>
        <ElfDialogHeader>
          <ElfDialogTitle>Anahtarın hazır</ElfDialogTitle>
          <ElfDialogDescription>Şimdi kopyala: bu pencere kapanınca anahtarı bir daha göremezsin.</ElfDialogDescription>
        </ElfDialogHeader>
        <div class="flex items-center gap-2">
          <code class="min-w-0 flex-1 select-all break-all rounded-md bg-muted p-3 text-sm">{{ newKey }}</code>
          <ElfButton variant="outline" size="icon" aria-label="Anahtarı kopyala" @click="copy">
            <Check v-if="copied" /><Copy v-else />
          </ElfButton>
        </div>
        <ElfDialogFooter>
          <ElfDialogClose as-child><ElfButton>Kopyaladım</ElfButton></ElfDialogClose>
        </ElfDialogFooter>
      </ElfDialogContent>
    </ElfDialog>

    <ElfAlertDialog v-model:open="confirmOpen">
      <ElfAlertDialogContent>
        <ElfAlertDialogHeader>
          <ElfAlertDialogTitle>Anahtar iptal edilsin mi?</ElfAlertDialogTitle>
          <ElfAlertDialogDescription>
            “{{ revoking?.name }}” anahtarını kullanan CLI'lar hemen bağlantısını kaybeder. Bu geri alınamaz.
          </ElfAlertDialogDescription>
        </ElfAlertDialogHeader>
        <ElfAlertDialogFooter>
          <ElfAlertDialogCancel>Vazgeç</ElfAlertDialogCancel>
          <ElfAlertDialogAction variant="destructive" @click="revoke">İptal et</ElfAlertDialogAction>
        </ElfAlertDialogFooter>
      </ElfAlertDialogContent>
    </ElfAlertDialog>
  </div>
</template>
