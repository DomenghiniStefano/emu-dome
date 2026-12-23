<script setup lang="ts">
// The body of «Ordina e filtra» (r02 L03, inside LibraryToolbar's Popover: a panel under its button
// on the desktop, the sheet on the phone, the TV panel): on the phone «Vista» (Lista / Griglia, this
// device's `library.view`), then «Ordina per» (the `library.sort` setting) as a RadioGroup and the
// view's own «Mostra» switches as Checkboxes. Each choice is worth at once; the Popover's
// «Ripristina» puts them back. Off the phone the two groups side by side (r02-l03-ordina-e-filtra-d).
import { computed, type FunctionalComponent } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Checkbox, CheckboxGroup } from '@/design-system/components/checkbox'
import { GroupLabel } from '@/design-system/components/popover'
import { RadioGroup, RadioGroupItem } from '@/design-system/components/radio-group'
import { Segmented, SegmentedItem } from '@/design-system/components/segmented'
import { GAMES_VIEWS, isGamesView, type GamesView } from './libraryView'
import { SHOW_KEYS, SORTS, isSort, showLabelKey, type ShowKey, type Sort } from './librarySort'
import { FILTERS_SIDE, FILTERS_SIDE_COLUMN } from './variants'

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
/** No box: what it holds is its parent's children. */
const Flat: FunctionalComponent = (_, { slots }) => slots.default?.()

const sortModel = computed({
  get: () => props.sort,
  set: v => isSort(v) && emit('sort', v),
})
const viewModel = computed({
  get: () => props.view ?? 'list',
  set: v => isGamesView(v) && emit('view', v),
})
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
  <!-- The phone's sheet lays its body's children one under the other: the groups stay its
  children there; elsewhere each group is a column. -->
  <component :is="phone ? Flat : 'div'" :class="phone ? undefined : FILTERS_SIDE">
    <component :is="phone ? Flat : 'div'" :class="phone ? undefined : FILTERS_SIDE_COLUMN">
      <GroupLabel>{{ t('library.filters.sortBy') }}</GroupLabel>
      <RadioGroup v-model="sortModel" :label="t('library.filters.sortBy')">
        <RadioGroupItem v-for="s in SORTS" :key="s" :value="s">{{
          t(`library.sort.${s}`)
        }}</RadioGroupItem>
      </RadioGroup>
    </component>
    <component :is="phone ? Flat : 'div'" :class="phone ? undefined : FILTERS_SIDE_COLUMN">
      <GroupLabel>{{ t('library.filters.show') }}</GroupLabel>
      <CheckboxGroup :label="t('library.filters.show')">
        <Checkbox
          v-for="k in SHOW_KEYS"
          :key="k"
          :model-value="show[k]"
          @update:model-value="emit('toggle', k)"
          >{{ t(showLabelKey(k, phone)) }}</Checkbox
        >
      </CheckboxGroup>
    </component>
  </component>
</template>
