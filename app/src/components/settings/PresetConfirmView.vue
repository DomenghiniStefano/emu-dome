<script setup lang="ts">
// The confirmation before a settings preset is applied (`presets.preset`), as it is drawn, on the
// Kit's Dialog: the list of what changes, «<setting name>: <old> → <new>», and «Applica» (the High,
// the focus) / «Annulla» (B and the × too). `rows` is null while the changes are asked for (the
// apply button turns); with nothing to change it says so and offers only the way out, which
// takes the focus. PresetConfirmDialog connects it to Rust; the Kit shows it with made-up rows.
// `escapeCloses`: outside the game Esc and a press on the scrim are the way out too; over the game
// the Dialog leaves both alone (Dialog's `overGame`).
// Each change is a focus stop, whole on as many lines as it takes: that is how the controller
// scrolls a list longer than the screen (as the quick menu's ShortcutsPage).
import { computed, nextTick, watch } from 'vue'
import { Check } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { activeScopeRoot } from '@/nav'
import type { Preset } from '@/emu'
import { ButtonEmphasis } from '@/design-system/components/button'
import { NoteTone } from '@/design-system/components/field'
import { Dialog, type DialogAction } from '@/design-system/components/dialog'
import { List, ListItem } from '@/design-system/components/list'
import { Text } from '@/design-system/components/text'
import { presetName, type ChangeRow } from './presetChanges'

const props = defineProps<{
  preset: Preset
  rows: ChangeRow[] | null
  /** The apply is running. */
  busy: boolean
  /** Why the apply was refused: the dialog's error note. */
  error?: string | null
  escapeCloses?: boolean
}>()
const emit = defineEmits<{ apply: []; close: [] }>()
const { t, te } = useI18n()

const name = computed(() => presetName(props.preset, { t, te }))
/** Nothing to change: no «Applica», the way out takes the focus. */
const nothing = computed(() => props.rows !== null && props.rows.length === 0)
const text = computed(() => {
  if (props.rows === null) return undefined
  return nothing.value ? t('presets.none') : t('presets.intro')
})

const actions = computed<DialogAction[]>(() =>
  nothing.value
    ? [
        {
          label: t('presets.close'),
          emphasis: ButtonEmphasis.Medium,
          run: () => emit('close'),
        },
      ]
    : [
        {
          label: t('presets.cancel'),
          emphasis: ButtonEmphasis.Medium,
          disabled: props.busy,
          run: () => emit('close'),
        },
        {
          label: t('presets.apply'),
          icon: Check,
          emphasis: ButtonEmphasis.High,
          busy: props.busy || props.rows === null,
          run: () => emit('apply'),
        },
      ],
)

// The plan arrives empty after the view opened: «Applica», which held the focus, goes away, so the
// focus moves to the way out instead of falling out of the dialog (items 13, 53). The Dialog marks
// the action that has the first focus.
watch(nothing, now => {
  const dialog = activeScopeRoot()
  if (now) void nextTick(() => dialog?.querySelector<HTMLElement>('[data-dialog-initial]')?.focus())
})
</script>

<template>
  <!-- Nothing closes it while the preset is applied: it would look cancelled. Held here, not
       `locked`, which would take the × and the handle away mid-press (as CloudConflictDialog). -->
  <Dialog
    :open="true"
    :title="t('presets.title', { name })"
    :text="text"
    :actions="actions"
    :note="error ?? undefined"
    :note-tone="NoteTone.Error"
    :over-game="!escapeCloses"
    @update:open="open => !open && !busy && emit('close')"
  >
    <template v-if="rows?.length" #default>
      <List role="list">
        <ListItem
          v-for="row in rows"
          :key="row.key"
          as="div"
          role="listitem"
          tabindex="0"
          data-ring="inset"
          class="tv:nav-focus:bg-surface-bright"
        >
          <Text as="span">{{ row.text }}</Text>
        </ListItem>
      </List>
    </template>
  </Dialog>
</template>
