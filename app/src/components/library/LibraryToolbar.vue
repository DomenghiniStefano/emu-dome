<script setup lang="ts">
// «I tuoi giochi» over the grid: the console chips, the order and L03, «Aggiungi giochi» (a folder
// or files, AddGamesMenu).
import { useI18n } from '@/i18n/typed'
import type { ConsoleId } from '@/emu'
import AddGamesMenu from './AddGamesMenu.vue'
import type { ShowKey, Sort } from './librarySort'
import ConsoleChips from './ConsoleChips.vue'
import type { ConsoleChip } from './libraryView'
import SortFilterButton from './SortFilterButton.vue'
import { Heading } from '@/design-system-legacy/components/heading'

defineProps<{
  chips: ConsoleChip[]
  /** The chips take the view's first focus. */
  initialChip: boolean
  sort: Sort
  show: Record<ShowKey, boolean>
  /** A picker is open: «Aggiungi giochi» turns. */
  adding?: boolean
}>()
const consoleFilter = defineModel<ConsoleId | 'all'>('console', { required: true })
const emit = defineEmits<{
  sort: [Sort]
  toggle: [ShowKey]
  reset: []
  addFolder: []
  addFiles: []
}>()

const { t } = useI18n()
</script>

<template>
  <div class="flex flex-wrap items-center gap-legacy-8">
    <Heading class="mr-legacy-8">{{ t('library.yourGames') }}</Heading>
    <ConsoleChips v-model="consoleFilter" :chips="chips" :initial="initialChip" />
    <!-- The sort and «Aggiungi giochi» stay together at the row's end: in a narrow window they
         go under the chips as one group (on a phone, one under the other). -->
    <div class="ml-auto flex min-w-legacy-0 flex-wrap items-center gap-legacy-8">
      <SortFilterButton
        :sort="sort"
        :show="show"
        @sort="s => emit('sort', s)"
        @toggle="k => emit('toggle', k)"
        @reset="emit('reset')"
      />
      <AddGamesMenu
        :adding="adding"
        @add-folder="emit('addFolder')"
        @add-files="emit('addFiles')"
      />
    </div>
  </div>
</template>
