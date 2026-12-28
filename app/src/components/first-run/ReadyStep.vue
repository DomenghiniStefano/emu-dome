<script setup lang="ts">
// «Tutto pronto» (S06, a01-150 … a01-153): how many games are in the Library (none: they can be
// added whenever; «EmuDome non include giochi» comes back through the scene), and how to open the
// quick menu in game: its button or Indietro on the phone, Esc or Home on a computer. While a
// search still runs the library is not complete: the line says the search goes on and how many it
// found so far, never «no games».
import { computed } from 'vue'
import { Menu } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { FieldNote } from '@/design-system/components/field'
import { Kbd, KbdShape } from '@/design-system/components/kbd'
import { library } from '@/lib/library'
import OnbHead from './OnbHead.vue'

defineProps<{ titleId: string; touch: boolean }>()
const { t } = useI18n()
const lead = computed(() => {
  if (library.scanning) {
    const found = library.progress?.found ?? 0
    return t('firstRun.ready.searching', { n: found }, found)
  }
  const n = library.games.length
  return t('firstRun.ready.count', { n }, n)
})
</script>

<template>
  <OnbHead :title-id="titleId" :title="t('firstRun.ready.title')">{{ lead }}</OnbHead>
  <FieldNote class="cs-aiuto">
    <i18n-t v-if="touch" keypath="firstRun.ready.hintPhone" scope="global">
      <template #menu>
        <Kbd :icon="Menu" :label="t('toolbar.quickMenu')" />
      </template>
    </i18n-t>
    <i18n-t v-else keypath="firstRun.ready.hintDesktop" scope="global">
      <template #esc>
        <Kbd>{{ t('flow.hintEsc') }}</Kbd>
      </template>
      <template #home>
        <Kbd :shape="KbdShape.Shoulder">{{ t('flow.hintHome') }}</Kbd>
      </template>
    </i18n-t>
  </FieldNote>
</template>
