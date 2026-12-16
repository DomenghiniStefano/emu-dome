<script setup lang="ts">
// The body of «Ordina e filtra» (r02 L03, inside LibraryToolbar's Popover: a panel under its button
// on the desktop, the sheet on the phone, the TV panel): on the phone «Vista» (Lista / Griglia, this
// device's `library.view`), then «Ordina per» (the `library.sort` setting) as a RadioGroup and the
// view's own «Mostra» switches as Checkboxes. Each choice is worth at once; the Popover's
// «Ripristina» puts them back.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Checkbox } from '@/design-system/components/checkbox'
import { GroupLabel } from '@/design-system/components/popover'
import { RadioGroup, RadioGroupItem } from '@/design-system/components/radio-group'
import { Segmented, SegmentedItem } from '@/design-system/components/segmented'
import { GAMES_VIEWS, isGamesView, type GamesView } from './libraryView'
import { SHOW_KEYS, SORTS, isSort, type ShowKey, type Sort } from './librarySort'

const props = defineProps<{
  sort: Sort
  show: Record<ShowKey, boolean>
  /** The phone's Lista / Griglia; none on the desktop (Settings has it). */
  view?: GamesView | null
  /** «Solo quelli su questo telefono» (or «computer»). */
  phone: boolean
}>()
const emit = defineEmits<{ sort: [Sort]; toggle: [ShowKey]; view: [GamesView] }>()
const { t } = useI18n()

const sortModel = computed({
  get: () => props.sort,
  set: v => isSort(v) && emit('sort', v),
})
const viewModel = computed({
  get: () => props.view ?? 'list',
  set: v => isGamesView(v) && emit('view', v),
})
const showLabel = (k: ShowKey) =>
  k === 'here' && props.phone ? t('library.show.herePhone') : t(`library.show.${k}`)
</script>

<template>
  <template v-if="view">
    <GroupLabel>{{ t('library.filters.view') }}</GroupLabel>
    <Segmented v-model="viewModel" :label="t('library.filters.view')">
      <SegmentedItem v-for="id in GAMES_VIEWS" :key="id" :value="id">{{
        t(`settings.library.view.option.${id}`)
      }}</SegmentedItem>
    </Segmented>
  </template>
  <GroupLabel>{{ t('library.filters.sortBy') }}</GroupLabel>
  <RadioGroup v-model="sortModel" :label="t('library.filters.sortBy')">
    <RadioGroupItem v-for="s in SORTS" :key="s" :value="s">{{
      t(`library.sort.${s}`)
    }}</RadioGroupItem>
  </RadioGroup>
  <GroupLabel>{{ t('library.filters.show') }}</GroupLabel>
  <Checkbox
    v-for="k in SHOW_KEYS"
    :key="k"
    :model-value="show[k]"
    @update:model-value="emit('toggle', k)"
    >{{ showLabel(k) }}</Checkbox
  >
</template>
