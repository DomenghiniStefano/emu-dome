<script setup lang="ts">
// The confirmation before a settings preset is applied, connected to Rust (usePresetConfirm):
// one dialog for every place that offers a preset: the Settings › Preimpostazioni cards and E12's
// «Applica …» (the HUD's Snackbar, the quick menu's Banner). It is open while mounted: the parent shows it with `v-if` and
// drops it on `close` (cancelled, or the changes could not be read) or `applied`. Drawn by
// PresetConfirmView.
import type { Preset } from '@/emu'
import PresetConfirmView from './PresetConfirmView.vue'
import { usePresetConfirm } from './usePresetConfirm'

const props = defineProps<{
  preset: Preset
  /** Outside the game Esc is the dialog's safe exit too (PresetConfirmView). */
  escapeCloses?: boolean
}>()
const emit = defineEmits<{ close: []; applied: [] }>()

const { rows, busy, error, apply } = usePresetConfirm(() => props.preset, {
  applied: () => emit('applied'),
  failed: () => emit('close'),
})
</script>

<template>
  <PresetConfirmView
    :preset="preset"
    :rows="rows"
    :busy="busy"
    :error="error"
    :escape-closes="escapeCloses"
    @apply="apply"
    @close="emit('close')"
  />
</template>
