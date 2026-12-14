<script setup lang="ts">
// E12: the game runs slower than normal; «Applica «Prestazioni massime»» (the accent, the focus)
// opens the settings presets' own confirmation (PresetConfirmDialog, shared with Settings) over
// this dialog, and applying keeps the game running; «Non ora» is the quiet way out.
import { computed, ref } from 'vue'
import { Gauge } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import type { Preset } from '@/emu'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { DialogFooterLayout, DialogTone } from '@/design-system-legacy/components/dialog'
import PresetConfirmDialog from '@/components/settings/PresetConfirmDialog.vue'
import { presetName } from '@/components/settings/presetChanges'
import FlowDialog from './FlowDialog.vue'

defineProps<{ fps: number; target: number }>()
const emit = defineEmits<{ close: [] }>()
const { t, te } = useI18n()

/** The preset E12 suggests: the lightest one. */
const PRESET: Preset = 'performance'
const preset = computed(() => presetName(PRESET, { t, te }))
/** The preset's confirmation is open over the dialog. */
const confirming = ref(false)
</script>

<template>
  <FlowDialog
    :title="t('flow.slowTitle', { fps: Math.round(fps), target: Math.round(target) })"
    :tone="DialogTone.Warning"
    :footer="DialogFooterLayout.Stack"
    @back="emit('close')"
  >
    <p class="m-legacy-0">{{ t('flow.slowText', { preset }) }}</p>
    <template #actions>
      <Button :variant="ButtonVariant.Soft" :size="ButtonSize.Medium" @click="emit('close')">
        {{ t('flow.notNow') }}
      </Button>
      <Button
        :variant="ButtonVariant.Primary"
        :size="ButtonSize.Medium"
        :icon="Gauge"
        data-nav-initial
        @click="confirming = true"
      >
        {{ t('flow.slowApply', { preset }) }}
      </Button>
    </template>
  </FlowDialog>
  <PresetConfirmDialog
    v-if="confirming"
    :preset="PRESET"
    @close="confirming = false"
    @applied="emit('close')"
  />
</template>
