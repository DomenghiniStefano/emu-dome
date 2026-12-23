<script setup lang="ts">
// The Library composed from the new components with fake data (invented games, covers generated
// or drawn in code): the frame, «Continua a giocare» and the grid with its console filters. Shown
// at the page's density. What a press does is written under it.
import { ref } from 'vue'
import { Plus } from '@lucide/vue'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { Chip, ChipRow } from '@/design-system/components/chip'
import { ContinueCard, ContinueCards } from '@/design-system/components/continue-card'
import { CoverTile, CoverTiles } from '@/design-system/components/cover-tile'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { SectionPage } from '@/design-system/components/section-page'
import { KitDensity, useKit } from '@/design-system/kit/kitState'
import { GAMES, art } from '@/design-system/kit/sections/gameSamples'
import FeatureFrame from './FeatureFrame.vue'

const kit = useKit()
const [pocket, dual, mountain, pixel, colour, starlight] = GAMES
const shot = art('#2c3f73', '#3f6d52', 240, 160)
const chips = ref({ gba: true, nds: false, n3ds: false })
const last = ref('—')
// Called from the template's inline handlers (`@open="did('…')"`), so it sets, not returns a setter.
const did = (what: string) => (last.value = what)
</script>

<template>
  <div class="flex flex-col items-start gap-2">
    <FeatureFrame
      current="library"
      title="Libreria"
      :colors="[pocket!.color, dual!.color, starlight!.color]"
    >
      <template #bar>
        <Button
          :emphasis="ButtonEmphasis.Low"
          :icon="Plus"
          label="Aggiungi giochi"
          @click="did('Aggiungi giochi')"
        />
      </template>
      <SectionPage title="Libreria" :tab-title="kit.density === KitDensity.Tv">
        <LabelledBlock title="Continua a giocare">
          <ContinueCards>
            <ContinueCard
              :title="pocket!.title"
              :color="pocket!.color"
              :shot
              :meta="`${pocket!.short} · 14 h · oggi`"
              from="Automatico"
              lead
              @open="did('Apri: Pocket Quest Advance')"
              @play="did('Riprendi: Pocket Quest Advance')"
            />
            <ContinueCard
              :title="dual!.title"
              :color="dual!.color"
              :shot="art('#4a2c5b', '#2f5a6b', 240, 160)"
              :meta="`${dual!.short} · 40 h · 7 dic`"
              from="Slot 3"
              @open="did('Apri: Dual Screen Tales')"
              @play="did('Riprendi: Dual Screen Tales')"
            />
          </ContinueCards>
        </LabelledBlock>
        <LabelledBlock title="Tutti i giochi" aside="6 giochi">
          <ChipRow>
            <Chip v-model="chips.gba" :count="2">Game Boy Advance</Chip>
            <Chip v-model="chips.nds" :count="1">Nintendo DS</Chip>
            <Chip v-model="chips.n3ds" :count="1">Nintendo 3DS</Chip>
          </ChipRow>
          <CoverTiles>
            <CoverTile
              v-for="g in [pocket!, dual!, mountain!, pixel!, colour!, starlight!]"
              :key="g.title"
              :title="g.title"
              :color="g.color"
              :console="g.short"
              :resume="g === pocket"
              :meta="g === pixel ? 'Mai giocato' : '3 h · 3 dic'"
              @open="did(`Apri: ${g.title}`)"
              @play="did(`Gioca: ${g.title}`)"
            />
          </CoverTiles>
        </LabelledBlock>
      </SectionPage>
    </FeatureFrame>
    <span class="mt-1 font-mono text-caption text-ink-faint">Ultima azione: {{ last }}</span>
  </div>
</template>
