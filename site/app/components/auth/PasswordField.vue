<script setup lang="ts">
import { PASSWORD_MIN, passwordStrength } from '~~/shared/utils/password'
import { Eye, EyeOff } from '@lucide/vue'

// Password input with a show/hide button (a 44px target) and, for new passwords, a length rule and a strength hint.
const model = defineModel<string>({ required: true })
const props = withDefaults(defineProps<{
  label?: string
  /** `new-password` for sign-up and reset (password managers offer to generate one), `current-password` for sign-in. */
  autocomplete?: 'new-password' | 'current-password'
  /** Show the length rule and the strength meter. */
  strength?: boolean
  invalid?: boolean
}>(), { label: 'Password', autocomplete: 'current-password' })

const shown = ref(false)
const s = computed(() => passwordStrength(model.value))
const bars = [1, 2, 3, 4]
const color = computed(() => (s.value.level <= 1 ? 'bg-destructive' : s.value.level === 2 ? 'bg-warning' : 'bg-success'))
const hintId = useId()
</script>

<template>
  <ElfField :label="props.label" required :invalid="props.invalid">
    <ElfFieldControl>
      <div class="relative">
        <ElfInput
          v-model="model"
          :type="shown ? 'text' : 'password'"
          :name="props.autocomplete === 'current-password' ? 'password' : 'new-password'"
          :autocomplete="props.autocomplete"
          :minlength="props.strength ? PASSWORD_MIN : undefined"
          autocapitalize="none"
          autocorrect="off"
          spellcheck="false"
          class="h-11 pr-12"
          :aria-describedby="props.strength ? hintId : undefined"
        />
        <ElfButton
          type="button"
          variant="ghost"
          size="icon"
          class="absolute right-0 top-0 size-11"
          :aria-label="shown ? 'Hide password' : 'Show password'"
          :aria-pressed="shown"
          @click="shown = !shown"
        >
          <EyeOff v-if="shown" /><Eye v-else />
        </ElfButton>
      </div>
    </ElfFieldControl>
    <div v-if="props.strength" :id="hintId" class="flex flex-col gap-1.5 pt-1.5">
      <div class="flex gap-1" aria-hidden="true">
        <span v-for="b in bars" :key="b" class="h-1 flex-1 rounded-full" :class="b <= s.level ? color : 'bg-muted'" />
      </div>
      <p class="text-sm text-muted-foreground">
        At least {{ PASSWORD_MIN }} characters. Three or four random words make a strong password.
        <span v-if="s.label" class="font-medium text-foreground" aria-live="polite">{{ s.label }}.</span>
      </p>
    </div>
  </ElfField>
</template>
