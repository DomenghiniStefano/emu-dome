<script setup lang="ts">
// E12 (no frame: composed on the game flow's Dialog, as E11): the game runs slower than normal. A
// Warning Dialog; «Applica «Prestazioni massime»» (the High, the first focus) opens the settings
// presets' own confirmation (PresetConfirmDialog, shared with Settings) over this dialog, and
// applying keeps the game running; «Non ora» (Low), B and the × are the quiet way out. Esc does not
// close it (over the game it opens the quick menu).
import { computed, ref } from 'vue'
import { Gauge } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import type { Preset } from '@/emu'
import { ButtonEmphasis } from '@/design-system/components/button'
import { Dialog, DialogTone, type DialogAction } from '@/design-system/components/dialog'
import PresetConfirmDialog from '@/components/settings/PresetConfirmDialog.vue'
import { presetName } from '@/components/settings/presetChanges'

const props = defineProps<{ fps: number; target: number }>()
const emit = defineEmits<{ close: [] }>()
const { t, te } = useI18n()

/** The preset E12 suggests: the lightest one. */
const PRESET: Preset = 'performance'
const preset = computed(() => presetName(PRESET, { t, te }))
/** The preset's confirmation is open over the dialog. */
const confirming = ref(false)

// One answer only: B and the × both close it.
let closed = false
function close() {
  if (closed) return
  closed = true
  emit('close')
}

const actions = computed<DialogAction[]>(() => [
  { label: t('flow.notNow'), emphasis: ButtonEmphasis.Low, run: close },
  {
    label: t('flow.slowApply', { preset: preset.value }),
    icon: Gauge,
    emphasis: ButtonEmphasis.High,
    run: () => (confirming.value = true),
  },
])
</script>

<template>
  <Dialog
    :open="true"
    :title="t('flow.slowTitle', { fps: Math.round(props.fps), target: Math.round(props.target) })"
    :text="t('flow.slowText', { preset })"
    :tone="DialogTone.Warning"
    :actions
    keep-on-escape
    @update:open="open => !open && close()"
  />
  <PresetConfirmDialog
    v-if="confirming"
    :preset="PRESET"
    @close="confirming = false"
    @applied="close"
  />
</template>
