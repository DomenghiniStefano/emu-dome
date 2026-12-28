<script setup lang="ts">
// The Settings composed from the new components with fake data: the frame, the level the values
// are changed at (ScopeBar) and a block of rows with their controls. Shown at the page's density.
import { reactive } from 'vue'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List } from '@/design-system/components/list'
import { ScopeBarLevels as ScopeBar, type ScopeLevel } from '@/design-system/components/scope-bar'
import { SectionPage, SectionPageWidth } from '@/design-system/components/section-page'
import { Segmented, SegmentedItem } from '@/design-system/components/segmented'
import { Select } from '@/design-system/components/select'
import { SettingLayout, SettingRow } from '@/design-system/components/setting-row'
import { Slider } from '@/design-system/components/slider'
import { Switch } from '@/design-system/components/switch'
import { KitDensity, useKit } from '@/design-system/kit/kitState'
import { GAMES } from '@/design-system/kit/sections/gameSamples'
import FeatureFrame from './FeatureFrame.vue'

const kit = useKit()
const [pocket, dual, mountain] = GAMES
const consoles = [
  { value: 'gba', label: 'Game Boy Advance', short: 'GBA' },
  { value: 'nds', label: 'Nintendo DS', short: 'DS' },
]
const levels: ScopeLevel[] = [
  { value: 'global', name: 'Tutti i giochi', hint: 'Il valore di partenza per ogni gioco' },
  { value: 'console', name: 'Console', hint: 'Solo i giochi GBA', consoles },
]
const languages = [
  { value: 'system', label: 'Come il sistema' },
  { value: 'it', label: 'Italiano' },
  { value: 'en', label: 'English' },
]
const v = reactive({
  scope: 'global',
  console: 'gba',
  only: false,
  group: true,
  autosave: '5',
  lang: 'system',
  volume: 80,
})
</script>

<template>
  <FeatureFrame
    current="settings"
    title="Impostazioni"
    :colors="[pocket!.color, dual!.color, mountain!.color]"
  >
    <SectionPage
      title="Impostazioni"
      :width="SectionPageWidth.Page"
      :tab-title="kit.density === KitDensity.Tv"
    >
      <ScopeBar
        v-model="v.scope"
        v-model:console="v.console"
        v-model:changed-only="v.only"
        filter
        :levels
        note="Cambi il valore di partenza. Le console e i giochi con un valore proprio lo tengono."
      />
      <LabelledBlock title="Generali">
        <List>
          <SettingRow
            v-slot="p"
            as="label"
            :layout="SettingLayout.Keep"
            title="Raggruppa le versioni dello stesso gioco"
            desc="Un riquadro per gioco, con le sue versioni nei dettagli."
          >
            <Switch :id="p.controlId" v-model="v.group" :labelledby="p.labelledby" />
          </SettingRow>
          <SettingRow
            v-slot="p"
            title="Salvataggio rapido automatico"
            desc="Uno slot che EmuDome aggiorna da solo mentre giochi."
          >
            <Segmented
              v-model="v.autosave"
              label="Salvataggio rapido automatico"
              :aria-describedby="p.describedby"
            >
              <SegmentedItem value="1">1 min</SegmentedItem>
              <SegmentedItem value="5">5 min</SegmentedItem>
              <SegmentedItem value="off">Mai</SegmentedItem>
            </Segmented>
          </SettingRow>
          <SettingRow
            v-slot="p"
            title="Lingua"
            desc="La lingua di EmuDome. I giochi restano nella loro lingua."
          >
            <Select
              v-model="v.lang"
              :options="languages"
              :labelledby="p.labelledby"
              :aria-describedby="p.describedby"
            />
          </SettingRow>
          <SettingRow
            v-slot="p"
            title="Volume"
            desc="Volume dei giochi, indipendente dal volume del sistema."
          >
            <Slider v-model="v.volume" :value-text="`${v.volume} %`" :labelledby="p.labelledby" />
          </SettingRow>
        </List>
      </LabelledBlock>
    </SectionPage>
  </FeatureFrame>
</template>
