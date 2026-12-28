<script setup lang="ts">
// «I tuoi giochi»'s chips (package SCHERMATE.md 02 «L01», DS.md «Chip»: `ed-chiprow`, one line
// that scrolls sideways only, at every density). «Ordina e filtra» is not here: it sits in the
// block's head (LibrarySortButton, `ed-block__actions`).
// - First the L03 «Mostra» switches that are on (pressing one turns it off: on the phone the panel
//   is out of sight behind its button, #132), then one per console present with its count, in full
//   on the desktop and in TV, the short names on the phone (Kit «Chip»: no «Tutti»; several can be
//   on, none on is every console).
import { computed, nextTick, useTemplateRef } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Chip, ChipRow } from '@/design-system/components/chip'
import type { ConsoleId } from '@/emu'
import type { ConsoleChip } from './libraryView'
import { SHOW_KEYS, showLabelKey, type ShowKey } from './librarySort'

const props = defineProps<{
  chips: ConsoleChip[]
  /** The consoles whose chip is on. */
  consoles: ConsoleId[]
  show: Record<ShowKey, boolean>
  /** The phone: short names. */
  phone: boolean
  /** The page's first focus is on the first chip (no «Continua a giocare» to take it). */
  initial?: boolean
}>()
const emit = defineEmits<{ console: [ConsoleId, boolean]; toggle: [ShowKey] }>()
const { t } = useI18n()

const on = computed(() => SHOW_KEYS.filter(k => props.show[k]))

const row = useTemplateRef<{ $el: HTMLElement }>('row')
const chipEls = () => [
  ...(row.value?.$el.querySelectorAll<HTMLElement>('[data-slot="ed-chip"]') ?? []),
]
/** The block's head action, «Ordina e filtra». */
const orderButton = () =>
  row.value?.$el
    .closest('[data-slot="ed-block"]')
    ?.querySelector<HTMLElement>('[data-slot="ed-block__actions"] [data-slot="ed-btn"]')
/** A «Mostra» chip turned off goes from the row: the focus to the chip after it, else the one
 * before, else the order's button in the block's head (#132). */
async function turnOff(k: ShowKey) {
  const at = chipEls().findIndex(el => el === document.activeElement)
  emit('toggle', k)
  if (at < 0) return
  await nextTick()
  const left = chipEls()
  ;(left[at] ?? left[at - 1] ?? orderButton())?.focus()
}
</script>

<template>
  <ChipRow ref="row" role="group" :aria-label="t('library.filterConsole')">
    <Chip
      v-for="(k, i) in on"
      :key="k"
      :model-value="true"
      :data-nav-initial="initial && i === 0 ? '' : undefined"
      @update:model-value="turnOff(k)"
      >{{ t(showLabelKey(k, phone)) }}</Chip
    >
    <Chip
      v-for="(c, i) in chips"
      :key="c.id"
      :data-nav-initial="initial && !on.length && i === 0 ? '' : undefined"
      :count="c.count"
      :model-value="consoles.includes(c.id)"
      @update:model-value="(v: boolean) => emit('console', c.id, v)"
      >{{ t(`${phone ? 'consoleShort' : 'console'}.${c.id}`) }}</Chip
    >
  </ChipRow>
</template>
