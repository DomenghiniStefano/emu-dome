<script setup lang="ts">
// A colour among a few (`colour`, `general.accent`): round swatches, the chosen one ringed.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import {
  Button,
  ButtonFade,
  ButtonSize,
  ButtonVariant,
} from '@/design-system-legacy/components/button'
import { swatchKey } from './settingRowModel'

const props = defineProps<{
  settingKey: string
  label: string
  swatches: string[]
  /** The chosen colour; none chosen means the first. */
  value: string
  disabled: boolean
}>()
const emit = defineEmits<{ set: [string] }>()
const { t, te } = useI18n()

const chosen = computed(() => props.value || props.swatches[0])
function swatchName(hex: string): string {
  const k = swatchKey(props.settingKey, hex)
  return te(k) ? t(k) : hex
}
</script>

<template>
  <div
    class="flex gap-legacy-8"
    :class="{ 'opacity-legacy-locked': disabled }"
    role="radiogroup"
    :aria-label="label"
  >
    <Button
      v-for="c in swatches"
      :key="c"
      :variant="ButtonVariant.Swatch"
      :size="ButtonSize.IconSmall"
      :fade="ButtonFade.None"
      role="radio"
      :aria-checked="chosen === c"
      :label="swatchName(c)"
      :style="{ background: c }"
      :disabled="disabled"
      @click="emit('set', c)"
    />
  </div>
</template>
