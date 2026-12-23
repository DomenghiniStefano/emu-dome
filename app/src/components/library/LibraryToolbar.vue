<script setup lang="ts">
// «I tuoi giochi»'s row over the games (r02 L01, L03): the Chips, and at the row's end «Ordina e
// filtra» (a Popover: LibraryFilters, «Ripristina» in its foot).
// - The Chips: first the L03 «Mostra» switches that are on (pressing one turns it off: on the phone
//   the panel is out of sight behind its button, #132), then one per console present with its
//   count, in full on the desktop and in TV, the short names on the phone (Kit «Chip»: no «Tutti»;
//   several can be on, none on is every console).
// - The order's button: «Ordina: ultima partita», a Low Small with the arrows; on the phone the
//   arrows alone («Ordina e filtra»).
import { computed, nextTick, useTemplateRef } from 'vue'
import { ArrowDownUp, RotateCcw } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Chip, ChipRow } from '@/design-system/components/chip'
import { Popover } from '@/design-system/components/popover'
import type { ConsoleId } from '@/emu'
import LibraryFilters from './LibraryFilters.vue'
import type { ConsoleChip, GamesView } from './libraryView'
import { SHOW_KEYS, showLabelKey, type ShowKey, type Sort } from './librarySort'
import { TOOLBAR, TOOLBAR_CHIPS } from './variants'

const props = defineProps<{
  chips: ConsoleChip[]
  /** The consoles whose chip is on. */
  consoles: ConsoleId[]
  sort: Sort
  show: Record<ShowKey, boolean>
  /** The phone: short names, the order's button an icon, «Vista» in the panel. */
  phone: boolean
  view: GamesView | null
  /** The page's first focus is on the first chip (no «Continua a giocare» to take it). */
  initial?: boolean
}>()
const emit = defineEmits<{
  console: [ConsoleId, boolean]
  sort: [Sort]
  toggle: [ShowKey]
  view: [GamesView]
  reset: []
}>()
const { t } = useI18n()

const on = computed(() => SHOW_KEYS.filter(k => props.show[k]))

const root = useTemplateRef<HTMLElement>('root')
const chipEls = () => [
  ...(root.value?.querySelectorAll<HTMLElement>('[data-slot="ed-chip"]') ?? []),
]
/** A «Mostra» chip turned off goes from the row: the focus to the chip after it, else the one
 * before, else the order's button (#132). */
async function turnOff(k: ShowKey) {
  const at = chipEls().findIndex(el => el === document.activeElement)
  emit('toggle', k)
  if (at < 0) return
  await nextTick()
  const left = chipEls()
  ;(
    left[at] ??
    left[at - 1] ??
    root.value?.querySelector<HTMLElement>('[data-slot="ed-btn"]')
  )?.focus()
}
const reset = computed(() => ({
  label: t('library.filters.reset'),
  icon: RotateCcw,
  // Frame r02-l03-p: «Ripristina» Low in the phone's sheet too.
  sheetEmphasis: ButtonEmphasis.Low,
  run: () => emit('reset'),
}))
</script>

<template>
  <div ref="root" :class="TOOLBAR">
    <ChipRow role="group" :aria-label="t('library.filterConsole')" :class="TOOLBAR_CHIPS">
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
    <Popover :title="t('library.filters.label')" :action="reset" :wide="!phone">
      <template #trigger>
        <!-- no-action: the Popover's trigger, which opens it -->
        <Button
          v-if="phone"
          :emphasis="ButtonEmphasis.Low"
          :icon="ArrowDownUp"
          :label="t('library.filters.label')"
        />
        <!-- no-action: the Popover's trigger, which opens it -->
        <Button
          v-else
          :emphasis="ButtonEmphasis.Low"
          :size="ButtonSize.Small"
          :icon="ArrowDownUp"
          >{{ t(`library.sortButton.${sort}`) }}</Button
        >
      </template>
      <LibraryFilters
        :sort
        :show
        :view="phone ? view : null"
        :phone
        @sort="s => emit('sort', s)"
        @toggle="k => emit('toggle', k)"
        @view="v => emit('view', v)"
      />
    </Popover>
  </div>
</template>
