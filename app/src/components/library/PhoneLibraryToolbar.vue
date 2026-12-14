<script setup lang="ts">
// The library's toolbar on the phone (#29, owner 2026-11-22, mockup «Libreria sul telefono»): the
// console chips by their short names on one row that scrolls sideways; under it, from the
// content's edge, the order (L03, its name alone, as wide as the row leaves it), the Lista /
// Griglia switch (`library.view`, this device's) and «+ Aggiungi» (a folder or files,
// AddGamesMenu). On its
// side, one row for both. No heading: the tab bar or the side column already says Libreria.
// The L03 switches that are on lead the chips' row (ActiveShowChips, #132): a tap turns one off,
// and the focus goes back to «Tutti».
import { nextTick, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ButtonSize } from '@/design-system-legacy/components/button'
import {
  Segmented,
  SegmentedItem,
  SegmentedVariant,
} from '@/design-system-legacy/components/segmented'
import type { ConsoleId } from '@/emu'
import { GAMES_VIEWS, isGamesView, type ConsoleChip, type GamesView } from './libraryView'
import type { ShowKey, Sort } from './librarySort'
import ActiveShowChips from './ActiveShowChips.vue'
import ConsoleChips from './ConsoleChips.vue'
import SortFilterButton from './SortFilterButton.vue'
import AddGamesMenu from './AddGamesMenu.vue'

defineProps<{
  chips: ConsoleChip[]
  sort: Sort
  show: Record<ShowKey, boolean>
  /** A picker is open: «Aggiungi» turns. */
  adding?: boolean
}>()
const consoleFilter = defineModel<ConsoleId | 'all'>('console', { required: true })
const view = defineModel<GamesView>('view', { required: true })
const emit = defineEmits<{
  sort: [Sort]
  toggle: [ShowKey]
  reset: []
  addFolder: []
  addFiles: []
}>()

const { t } = useI18n()

/** Segmented speaks strings: only the view's own ids are taken. */
function pick(v: string) {
  if (isGamesView(v)) view.value = v
}

const chipsRow = ref<HTMLElement | null>(null)
/** A switch turned off from its chip: its chip goes, the focus to «Tutti». */
async function turnOff(k: ShowKey) {
  emit('toggle', k)
  await nextTick()
  chipsRow.value?.querySelector<HTMLElement>('[data-nav-initial]')?.focus()
}
</script>

<template>
  <!-- On its side the window is short and wide: the chips and the tools share one row. -->
  <div class="flex flex-col gap-legacy-8 landscape:flex-row landscape:items-center">
    <!-- One row that scrolls sideways: the switches on, then the consoles. -->
    <div
      ref="chipsRow"
      class="flex min-w-legacy-0 gap-legacy-8 overflow-x-auto [scrollbar-width:none] landscape:flex-1"
    >
      <ActiveShowChips :show="show" @toggle="turnOff" />
      <ConsoleChips v-model="consoleFilter" class="shrink-0" :chips="chips" initial short />
    </div>
    <div class="flex items-center gap-legacy-8">
      <SortFilterButton
        class="flex-1"
        short
        :sort="sort"
        :show="show"
        @sort="s => emit('sort', s)"
        @toggle="k => emit('toggle', k)"
        @reset="emit('reset')"
      />
      <Segmented
        :model-value="view"
        :variant="SegmentedVariant.Bar"
        :aria-label="t('settings.library.view.name')"
        @update:model-value="pick"
      >
        <SegmentedItem v-for="id in GAMES_VIEWS" :key="id" :value="id">
          {{ t(`settings.library.view.option.${id}`) }}
        </SegmentedItem>
      </Segmented>
      <AddGamesMenu
        short
        :size="ButtonSize.Tool"
        :adding="adding"
        @add-folder="emit('addFolder')"
        @add-files="emit('addFiles')"
      />
    </div>
  </div>
</template>
