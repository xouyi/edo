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
          <ElfDialogTitle>{{ quote ? 'Add a note to the selected text' : 'Feedback' }}</ElfDialogTitle>
          <ElfDialogDescription>The agent that wrote the lesson will read this the next time it revises it.</ElfDialogDescription>
        </ElfDialogHeader>
        <blockquote v-if="quote" class="max-h-32 overflow-auto border-l-2 pl-3 text-sm text-muted-foreground">{{ quote }}</blockquote>
        <ElfField v-if="!quote" label="Type">
          <ElfFieldControl>
            <ElfSelect v-model="kind">
              <ElfSelectTrigger><ElfSelectValue /></ElfSelectTrigger>
              <ElfSelectContent>
                <ElfSelectItem value="note">Note</ElfSelectItem>
                <ElfSelectItem value="confused">I didn't get this</ElfSelectItem>
                <ElfSelectItem value="request">Explain more</ElfSelectItem>
              </ElfSelectContent>
            </ElfSelect>
          </ElfFieldControl>
        </ElfField>
        <ElfField label="Comment" :required="!quote">
          <ElfFieldControl>
            <ElfTextarea v-model="comment" :rows="4" :maxlength="2000" auto-resize />
          </ElfFieldControl>
        </ElfField>
        <ElfDialogFooter>
          <ElfDialogClose as-child><ElfButton type="button" variant="outline">Cancel</ElfButton></ElfDialogClose>
          <ElfButton type="submit" :loading="busy" :disabled="!quote && !comment.trim()">Save</ElfButton>
        </ElfDialogFooter>
      </form>
    </ElfDialogContent>
  </ElfDialog>
</template>
