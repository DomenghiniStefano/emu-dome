<script setup lang="ts">
// «Ordina e filtra» (package SCHERMATE.md 02 «L01», «L03», a02-000 / 006 / 008 / 009): in the head
// of «I tuoi giochi» (`ed-block__actions`), right of the title, over the chips' row. On the desktop
// and in TV «Ordina: ultima partita», a Low Small with the arrows; on the phone the arrows alone
// («Ordina e filtra» its name). It opens a Popover (the panel under it on the desktop, the sheet on
// the phone, the TV panel): LibraryFilters, «Ripristina» in its foot.
import { computed } from 'vue'
import { ArrowDownUp, RotateCcw } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Popover } from '@/design-system/components/popover'
import LibraryFilters from './LibraryFilters.vue'
import type { GamesView } from './libraryView'
import type { ShowKey, Sort } from './librarySort'

const props = defineProps<{
  sort: Sort
  show: Record<ShowKey, boolean>
  /** The phone: the button an icon, «Vista» in the panel. */
  phone: boolean
  view: GamesView | null
}>()
const emit = defineEmits<{ sort: [Sort]; toggle: [ShowKey]; view: [GamesView]; reset: [] }>()
const { t } = useI18n()

const reset = computed(() => ({
  label: t('library.filters.reset'),
  icon: RotateCcw,
  // a02-008: «Ripristina» Low in the phone's sheet too.
  sheetEmphasis: ButtonEmphasis.Low,
  run: () => emit('reset'),
}))
</script>

<template>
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
      <Button v-else :emphasis="ButtonEmphasis.Low" :size="ButtonSize.Small" :icon="ArrowDownUp">{{
        t(`library.sortButton.${props.sort}`)
      }}</Button>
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
</template>
