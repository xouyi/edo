<script setup lang="ts">
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ quote: string; busy: boolean; initialKind: 'note' | 'request' | 'confused' }>()
const emit = defineEmits<{ submit: [payload: { kind: 'note' | 'request' | 'confused'; comment: string }] }>()

const kind = ref(props.initialKind)
const comment = ref('')
watch(open, (o) => {
  if (o) {
    kind.value = props.initialKind
    comment.value = ''
  }
})
</script>

<template>
  <ElfDialog v-model:open="open">
    <ElfDialogContent>
      <form class="flex flex-col gap-4" @submit.prevent="emit('submit', { kind, comment })">
        <ElfDialogHeader>
          <ElfDialogTitle>{{ quote ? 'Seçilen metne not ekle' : 'Geri bildirim' }}</ElfDialogTitle>
          <ElfDialogDescription>Ders yazarı ajan bunu bir sonraki düzeltmede okuyacak.</ElfDialogDescription>
        </ElfDialogHeader>
        <blockquote v-if="quote" class="max-h-32 overflow-auto border-l-2 pl-3 text-sm text-muted-foreground">{{ quote }}</blockquote>
        <ElfField v-if="!quote" label="Tür">
          <ElfFieldControl>
            <ElfSelect v-model="kind">
              <ElfSelectTrigger><ElfSelectValue /></ElfSelectTrigger>
              <ElfSelectContent>
                <ElfSelectItem value="note">Not</ElfSelectItem>
                <ElfSelectItem value="confused">Anlamadım</ElfSelectItem>
                <ElfSelectItem value="request">Daha fazla açıkla</ElfSelectItem>
              </ElfSelectContent>
            </ElfSelect>
          </ElfFieldControl>
        </ElfField>
        <ElfField label="Yorum" :required="!quote">
          <ElfFieldControl>
            <ElfTextarea v-model="comment" :rows="4" :maxlength="2000" auto-resize />
          </ElfFieldControl>
        </ElfField>
        <ElfDialogFooter>
          <ElfDialogClose as-child><ElfButton type="button" variant="outline">Vazgeç</ElfButton></ElfDialogClose>
          <ElfButton type="submit" :loading="busy" :disabled="!quote && !comment.trim()">Kaydet</ElfButton>
        </ElfDialogFooter>
      </form>
    </ElfDialogContent>
  </ElfDialog>
</template>
