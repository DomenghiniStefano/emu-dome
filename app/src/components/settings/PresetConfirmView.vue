<script setup lang="ts">
// The confirmation before a settings preset is applied (`presets.preset`), as it is drawn: the
// list of what changes, «<setting name>: <old> → <new>», and «Applica» (the accent, the focus) /
// «Annulla» (the quiet way out, B too). `rows` is null while the changes are asked for (the
// apply button turns); with nothing to change it says so and offers only the way out, which
// takes the focus. PresetConfirmDialog connects it to Rust; the Kit shows it with made-up rows.
// `escapeCloses`: outside the game Escape is the safe exit too; in the game Escape keeps its
// meaning (the quick menu), as FlowDialog says.
import { computed, nextTick, useTemplateRef, watch } from 'vue'
import { Check } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import type { Preset } from '@/emu'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { DialogFooterLayout } from '@/design-system-legacy/components/dialog'
import FlowDialog from '@/components/game/FlowDialog.vue'
import { presetName, type ChangeRow } from './presetChanges'

const props = defineProps<{
  preset: Preset
  rows: ChangeRow[] | null
  /** The apply is running. */
  busy: boolean
  escapeCloses?: boolean
}>()
const emit = defineEmits<{ apply: []; close: [] }>()
const { t, te } = useI18n()

const name = computed(() => presetName(props.preset, { t, te }))
/** Nothing to change: no «Applica», the way out takes the focus. */
const nothing = computed(() => props.rows !== null && props.rows.length === 0)

// The plan arrives empty after the view opened: «Applica», which held the focus, goes away, so the
// focus moves to the way out instead of falling out of the dialog (items 13, 53).
const closeButton = useTemplateRef<{ $el: HTMLElement }>('closeButton')
watch(nothing, now => {
  if (now) void nextTick(() => closeButton.value?.$el.focus())
})
</script>

<template>
  <FlowDialog
    :title="t('presets.title', { name })"
    :footer="DialogFooterLayout.Stack"
    :escape-closes="escapeCloses"
    @back="emit('close')"
  >
    <p v-if="nothing" class="m-legacy-0">{{ t('presets.none') }}</p>
    <template v-else-if="rows">
      <p class="m-legacy-0">{{ t('presets.intro') }}</p>
      <ul class="m-legacy-0 flex list-none flex-col gap-legacy-4 p-legacy-0">
        <li v-for="row in rows" :key="row.key" class="font-legacy-medium text-legacy-ink">
          {{ row.text }}
        </li>
      </ul>
    </template>
    <template #actions>
      <Button
        ref="closeButton"
        :variant="ButtonVariant.Soft"
        :size="ButtonSize.Medium"
        :disabled="busy"
        :data-nav-initial="nothing ? '' : undefined"
        @click="emit('close')"
      >
        {{ nothing ? t('presets.close') : t('presets.cancel') }}
      </Button>
      <Button
        v-if="!nothing"
        :variant="ButtonVariant.Primary"
        :size="ButtonSize.Medium"
        :icon="Check"
        :loading="busy || rows === null"
        data-nav-initial
        @click="emit('apply')"
      >
        {{ t('presets.apply') }}
      </Button>
    </template>
  </FlowDialog>
</template>
