<script setup lang="ts">
import { RotateCcw } from '@lucide/vue'

const open = defineModel<boolean>('open', { required: true })
const viewport = useViewport()
const { prefs, set, style } = useReaderPrefs()
const sizeValue = computed(() => String(prefs.value.size))
const isDefault = computed(() => prefs.value.size === DEFAULT_READER_PREFS.size && prefs.value.width === DEFAULT_READER_PREFS.width)
</script>

<template>
  <ElfSheet v-model:open="open">
    <ElfSheetContent :side="viewport === 'phone' ? 'bottom' : 'right'" class="gap-5">
      <ElfSheetHeader>
        <ElfSheetTitle>Reading settings</ElfSheetTitle>
        <ElfSheetDescription>Saved on this device only.</ElfSheetDescription>
      </ElfSheetHeader>

      <div class="flex flex-col gap-5 px-4 pb-2">
        <div class="flex flex-col gap-2">
          <p id="rs-size" class="text-sm font-medium">Text size</p>
          <ElfToggleGroup type="single" joined variant="outline" aria-labelledby="rs-size" class="w-full" :model-value="sizeValue" @update:model-value="(v) => v && set({ size: Number(v) })">
            <ElfToggleGroupItem v-for="s in TEXT_SIZES" :key="s.id" :value="String(s.id)" :aria-label="s.label" class="h-12 flex-1" :style="{ fontSize: `${0.8 + s.id * 0.18}rem` }">
              Aa
            </ElfToggleGroupItem>
          </ElfToggleGroup>
          <p class="text-xs text-muted-foreground">{{ TEXT_SIZES[prefs.size]?.label }}</p>
        </div>

        <div class="flex flex-col gap-2">
          <p id="rs-width" class="text-sm font-medium">Line width</p>
          <ElfToggleGroup type="single" joined variant="outline" aria-labelledby="rs-width" class="w-full" :model-value="prefs.width" @update:model-value="(v) => v && set({ width: v as LineWidth })">
            <ElfToggleGroupItem v-for="w in LINE_WIDTHS" :key="w.id" :value="w.id" class="h-11 flex-1">{{ w.label }}</ElfToggleGroupItem>
          </ElfToggleGroup>
          <p class="text-xs text-muted-foreground">On a phone the line always fills the screen; the width applies on tablets and larger.</p>
        </div>

        <div class="reader rounded-lg border bg-card p-4" :style="style" aria-label="Preview">
          <p class="!my-0">A request gets its own <strong>context</strong>. Everything that runs for it reads from there, <code>await</code> or not.</p>
        </div>

        <ElfButton variant="ghost" class="min-h-11 self-start" :disabled="isDefault" @click="set({ ...DEFAULT_READER_PREFS })"><RotateCcw />Reset</ElfButton>
      </div>
    </ElfSheetContent>
  </ElfSheet>
</template>
