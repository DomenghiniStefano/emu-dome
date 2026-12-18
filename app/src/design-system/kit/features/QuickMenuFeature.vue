<script setup lang="ts">
// The quick menu over the paused game, composed from the new components with fake data: on the
// desktop and in TV the saves' strip, the speed and the tools with «Riprendi il gioco» at the
// foot; on the phone the first level (Carica · Salva · Riprendi, the tools). Shown at the page's
// density, over the game's picture and its veil.
import { ref } from 'vue'
import { RadioGroupItem } from 'reka-ui'
import {
  ArrowDownUp,
  Camera,
  History,
  LayoutGrid,
  Maximize,
  Play,
  Power,
  RefreshCw,
  Save,
  VolumeX,
} from '@lucide/vue'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { ButtonBar } from '@/design-system/components/buttonbar'
import { ChoiceGroup } from '@/design-system/components/card'
import { Kbd, KbdTone } from '@/design-system/components/kbd'
import {
  QuickMenu,
  QuickMenuActions,
  QuickMenuFoot,
  QuickMenuForm,
  QuickMenuSection,
  QuickMenuTile,
} from '@/design-system/components/quick-menu'
import { Segmented, SegmentedItem } from '@/design-system/components/segmented'
import {
  SlotTile,
  SlotTiles,
  SlotTilesForm,
  SlotTileUse,
} from '@/design-system/components/slot-tile'
import { ToolTile, ToolTiles, ToolTilesColumns } from '@/design-system/components/tool-tiles'
import { KitDensity, upright, useKit } from '@/design-system/kit/kitState'
import { GAMES } from '@/design-system/kit/sections/gameSamples'

const kit = useKit()
const [pocket, dual, , , , starlight] = GAMES
const game = {
  '--cover-1': pocket!.color,
  '--cover-2': dual!.color,
  '--cover-3': starlight!.color,
  background: 'linear-gradient(135deg, var(--cover-1), var(--cover-3) 55%, var(--cover-2))',
}
const size = () =>
  kit.density === KitDensity.Tv
    ? [1392, 783]
    : kit.density === KitDensity.Touch
      ? upright(kit)
        ? [360, 740]
        : [780, 360]
      : [1100, 640]
const frame = () => ({ ...game, width: `${size()[0]}px`, height: `${size()[1]}px` })
const shots = [45, 135, 225].map(
  deg => `linear-gradient(${deg}deg, var(--cover-1), var(--cover-2) 60%, var(--cover-3))`,
)
const strip = [
  { value: 'auto', name: 'Automatico', when: 'Oggi, 19:20' },
  { value: '1', name: 'Slot 1', when: 'Ieri, 17:30' },
  { value: '2', name: 'Slot 2', when: 'Oggi, 16:30' },
  { value: '3', name: 'Slot 3', empty: true },
]
const slot = ref('2')
const speed = ref('normal')
</script>

<template>
  <div
    class="relative flex flex-col justify-end overflow-hidden rounded-lg p-7 touch:p-0"
    :style="frame()"
  >
    <div class="absolute inset-0 bg-scrim-game" />
    <div class="relative">
      <QuickMenu v-if="kit.density === KitDensity.Touch">
        <QuickMenuActions tiles>
          <QuickMenuTile :icon="History" label="Carica" note="Slot 2" />
          <QuickMenuTile :icon="Save" label="Salva" note="Slot 2" />
          <QuickMenuTile :icon="Play" label="Riprendi" high />
        </QuickMenuActions>
        <ToolTiles :columns="ToolTilesColumns.Four" aria-label="Strumenti">
          <ToolTile :icon="Camera" label="Cattura" />
          <ToolTile :icon="VolumeX" label="Muto" :pressed="false" />
          <ToolTile :icon="ArrowDownUp" label="Scambia" :pressed="false" />
          <ToolTile :icon="LayoutGrid" label="Altro" />
        </ToolTiles>
      </QuickMenu>
      <QuickMenu
        v-else
        :form="kit.density === KitDensity.Tv ? QuickMenuForm.Wide : undefined"
        :title="kit.density === KitDensity.Tv ? pocket!.title : undefined"
      >
        <QuickMenuSection v-slot="{ titleId }" title="Salvataggi rapidi">
          <ChoiceGroup v-model="slot" :aria-labelledby="titleId" as-child>
            <SlotTiles :form="SlotTilesForm.Strip">
              <RadioGroupItem v-for="(s, i) in strip" :key="s.value" :value="s.value" as-child>
                <SlotTile :use="SlotTileUse.Choice" :name="s.name" :when="s.when" :empty="s.empty">
                  <template v-if="!s.empty" #shot
                    ><span :style="{ background: shots[i % shots.length] }"
                  /></template>
                </SlotTile>
              </RadioGroupItem>
            </SlotTiles>
          </ChoiceGroup>
          <QuickMenuActions>
            <Button :icon="History">Carica dallo slot 2</Button>
            <Button :icon="Save">Salva nello slot 2</Button>
          </QuickMenuActions>
        </QuickMenuSection>
        <QuickMenuSection title="Velocità">
          <Segmented v-model="speed" label="Velocità" block>
            <SegmentedItem value="normal">Normale</SegmentedItem>
            <SegmentedItem value="fast">Veloce</SegmentedItem>
            <SegmentedItem value="slow">Lento</SegmentedItem>
          </Segmented>
        </QuickMenuSection>
        <QuickMenuSection v-slot="{ titleId }" title="Strumenti">
          <ToolTiles :columns="ToolTilesColumns.Four" :aria-labelledby="titleId">
            <ToolTile :icon="Camera" label="Cattura schermata" />
            <ToolTile :icon="VolumeX" label="Muto" :pressed="false" />
            <ToolTile
              v-if="kit.density === KitDensity.Desktop"
              :icon="Maximize"
              label="A schermo intero"
              :pressed="false"
            />
            <ToolTile :icon="RefreshCw" label="Riavvia il gioco" />
          </ToolTiles>
        </QuickMenuSection>
        <QuickMenuFoot>
          <Button :icon="Power">Chiudi il gioco</Button>
          <ButtonBar label="Tasti" />
          <Button :emphasis="ButtonEmphasis.High" :icon="Play"
            >Riprendi il gioco<Kbd :tone="KbdTone.OnAccent">Esc</Kbd></Button
          >
        </QuickMenuFoot>
      </QuickMenu>
    </div>
  </div>
</template>
