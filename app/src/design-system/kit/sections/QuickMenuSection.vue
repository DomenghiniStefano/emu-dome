<script setup lang="ts">
// Kit «QuickMenu» (project/components/QuickMenu/preview.html), block by block: the whole menu over
// the paused game on the desktop, the phone's sheet, its first level, «Altro», «Tutti gli slot»
// with the action bar, the phone on its side, and TV's wide first level (README v2.1: the slots
// with Carica and Salva beside them, the low tools, the hints in the foot). Drawn only; fake data;
// each sample only at its own density.
import { ref } from 'vue'
import {
  ArrowDownUp,
  Camera,
  Ellipsis,
  Gamepad2,
  History,
  LayoutGrid,
  Maximize,
  Monitor,
  Play,
  Power,
  RefreshCw,
  Save,
  Undo2,
  VolumeX,
} from '@lucide/vue'
import { RadioGroupItem } from 'reka-ui'
import { ActionBar } from '@/design-system/components/action-bar'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { ButtonBar, ButtonHint } from '@/design-system/components/buttonbar'
import { ChoiceGroup } from '@/design-system/components/card'
import { Kbd, KbdShape, KbdTone } from '@/design-system/components/kbd'
import { Link, LinkPlacement } from '@/design-system/components/link'
import { ListItem, ListItemTrail } from '@/design-system/components/list'
import {
  QuickMenu,
  QuickMenuActions,
  QuickMenuFoot,
  QuickMenuForm,
  QuickMenuHint,
  QuickMenuLevel,
  QuickMenuPages,
  QuickMenuSaves,
  QuickMenuSection,
  QuickMenuSep,
  QuickMenuShort,
  QuickMenuStatus,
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
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()
const is = (density: KitDensity) => kit.density === density

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-xl font-mono text-caption text-ink-faint'
const stage = 'relative overflow-hidden rounded-lg p-7'
const scrim = 'absolute inset-0 bg-scrim-game'
const over = 'relative'
const phone = 'relative flex flex-col justify-end overflow-hidden rounded-3xl'
const side = 'relative overflow-hidden bg-bg'
const sideGame = 'absolute inset-y-0 left-0 grid place-items-center bg-letterbox'
const w = (px: number) => ({ width: `${px}px` })
const wh = (width: number, height: number) => ({ width: `${width}px`, height: `${height}px` })
const game = {
  background: 'linear-gradient(135deg, var(--cover-1), var(--cover-3) 55%, var(--cover-2))',
}
// Moments of the game: the cover colours at three angles (no literal colour in the Kit).
const shots = [45, 135, 225].map(
  deg => `linear-gradient(${deg}deg, var(--cover-1), var(--cover-2) 60%, var(--cover-3))`,
)
const pic = (i: number) => ({ background: shots[i % shots.length] })
const strip: { value: string; name: string; when?: string; empty?: boolean }[] = [
  { value: 'auto', name: 'Automatico', when: 'Oggi, 19:20' },
  { value: '1', name: 'Slot 1', when: 'Ieri, 17:30' },
  { value: '2', name: 'Slot 2', when: 'Oggi, 16:30' },
  { value: '3', name: 'Slot 3', empty: true },
  { value: '4', name: 'Slot 4', empty: true },
]
const all: typeof strip = [
  ...strip,
  ...[5, 6, 7].map(n => ({ value: `${n}`, name: `Slot ${n}`, empty: true })),
]
const slot = ref('2')
const speed = ref('fast')
</script>

<template>
  <section v-if="is(KitDensity.Desktop)" :class="block">
    <h3 :class="head">Scrivania · il menu rapido sopra il gioco in pausa</h3>
    <div :class="ex">
      <div :class="stage" :style="[game, w(720)]">
        <div :class="scrim" />
        <div :class="over">
          <QuickMenu>
            <QuickMenuSection title="Salvataggi rapidi">
              <ChoiceGroup v-model="slot" aria-label="Salvataggi rapidi" as-child>
                <SlotTiles :form="SlotTilesForm.Strip">
                  <RadioGroupItem v-for="(s, i) in strip" :key="s.value" :value="s.value" as-child>
                    <SlotTile
                      :use="SlotTileUse.Choice"
                      :name="s.name"
                      :when="s.when"
                      :empty="s.empty"
                    >
                      <template v-if="!s.empty" #shot><span :style="pic(i)" /></template>
                    </SlotTile>
                  </RadioGroupItem>
                </SlotTiles>
              </ChoiceGroup>
              <QuickMenuActions>
                <Button :icon="History"
                  ><span>Carica <QuickMenuShort>dallo slot 2</QuickMenuShort></span
                  ><Kbd>F4</Kbd></Button
                >
                <Button :icon="Save"
                  ><span>Salva <QuickMenuShort>nello slot 2</QuickMenuShort></span
                  ><Kbd>F1</Kbd></Button
                >
              </QuickMenuActions>
              <template #link
                ><Link :placement="LinkPlacement.Standalone">Tutti gli slot</Link></template
              >
            </QuickMenuSection>
            <QuickMenuSection title="Velocità">
              <Segmented v-model="speed" label="Velocità" block>
                <SegmentedItem value="normal"
                  >Normale<QuickMenuHint>1×</QuickMenuHint></SegmentedItem
                >
                <SegmentedItem value="fast">Veloce<QuickMenuHint>4×</QuickMenuHint></SegmentedItem>
                <SegmentedItem value="slow">Lento<QuickMenuHint>0,5×</QuickMenuHint></SegmentedItem>
              </Segmented>
              <template #link
                ><Link :placement="LinkPlacement.Standalone">Imposta le velocità</Link></template
              >
            </QuickMenuSection>
            <QuickMenuSection v-slot="{ titleId }" title="Strumenti">
              <ToolTiles :columns="ToolTilesColumns.Four" :aria-labelledby="titleId">
                <ToolTile :icon="Camera" label="Cattura schermata" />
                <ToolTile :icon="VolumeX" label="Muto" pressed />
                <ToolTile :icon="Maximize" label="A schermo intero" :pressed="false" />
                <ToolTile :icon="RefreshCw" label="Riavvia il gioco" />
              </ToolTiles>
            </QuickMenuSection>
            <QuickMenuPages label="Altre impostazioni">
              <ListItem :icon="Monitor" title="Schermi e immagine" :trail="ListItemTrail.Page" />
              <ListItem :icon="Gamepad2" title="Controlli" :trail="ListItemTrail.Page" />
            </QuickMenuPages>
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
      <span :class="cap"
        >Vetro spesso sopra il velo del gioco; una sola Principale, «Riprendi il gioco»; il piede
        resta in fondo mentre il pannello scorre</span
      >
    </div>
  </section>

  <section v-if="is(KitDensity.Touch)" :class="block">
    <h3 :class="head">Telefono · primo livello, «Altro» e «Tutti gli slot»</h3>
    <div :class="row">
      <div :class="ex">
        <div :class="phone" :style="[game, wh(360, 740)]">
          <QuickMenu>
            <QuickMenuStatus text="Caricato lo slot 1">
              <Button :emphasis="ButtonEmphasis.Low" :size="ButtonSize.Small" :icon="Undo2"
                >Annulla il caricamento</Button
              >
            </QuickMenuStatus>
            <QuickMenuActions tiles>
              <QuickMenuTile :icon="History" label="Carica" note="Slot 1" />
              <QuickMenuTile :icon="Save" label="Salva" note="Slot 1" />
              <QuickMenuTile :icon="Play" label="Riprendi" high />
            </QuickMenuActions>
            <ToolTiles :columns="ToolTilesColumns.Four" aria-label="Strumenti">
              <ToolTile :icon="Camera" label="Cattura" />
              <ToolTile :icon="VolumeX" label="Muto" :pressed="false" />
              <ToolTile :icon="ArrowDownUp" label="Scambia" pressed />
              <ToolTile :icon="Ellipsis" label="Altro" />
            </ToolTiles>
          </QuickMenu>
        </div>
        <span :class="cap"
          >Primo livello: l’esito, gli strumenti, Carica · Salva, «Riprendi» a tutta larghezza in
          fondo</span
        >
      </div>

      <div :class="ex">
        <div :class="phone" :style="[game, wh(360, 740)]">
          <QuickMenu>
            <QuickMenuLevel title="Altro" />
            <QuickMenuPages label="Salvataggi e velocità">
              <ListItem :icon="Save" title="Tutti gli slot" :trail="ListItemTrail.Page" />
              <ListItem
                :icon="Play"
                title="Velocità"
                value="Veloce 4×"
                :trail="ListItemTrail.Page"
              />
            </QuickMenuPages>
            <QuickMenuSection v-slot="{ titleId }" title="Strumenti">
              <ToolTiles :columns="ToolTilesColumns.Three" :aria-labelledby="titleId">
                <ToolTile :icon="Camera" label="Cattura" />
                <ToolTile :icon="ArrowDownUp" label="Scambia" pressed />
                <ToolTile :icon="VolumeX" label="Muto" :pressed="false" />
              </ToolTiles>
            </QuickMenuSection>
            <QuickMenuPages label="Pagine">
              <ListItem :icon="Monitor" title="Schermi e immagine" :trail="ListItemTrail.Page" />
              <ListItem :icon="Gamepad2" title="Controlli" :trail="ListItemTrail.Page" />
              <ListItem
                :icon="LayoutGrid"
                title="Modifica la disposizione"
                :trail="ListItemTrail.Page"
              />
            </QuickMenuPages>
            <QuickMenuSep />
            <QuickMenuPages>
              <ListItem :icon="RefreshCw" title="Riavvia il gioco" />
            </QuickMenuPages>
          </QuickMenu>
        </div>
        <span :class="cap"
          >«Altro»: nella riga del titolo «Riprendi» piccolo; Riavvia il gioco ultimo, dopo il
          separatore</span
        >
      </div>

      <div :class="ex">
        <div :class="phone" :style="[game, wh(360, 740)]">
          <QuickMenu :style="{ height: '600px' }">
            <QuickMenuLevel title="Tutti gli slot" />
            <ChoiceGroup v-model="slot" aria-label="Tutti gli slot" as-child>
              <SlotTiles :form="SlotTilesForm.Panel">
                <RadioGroupItem v-for="(s, i) in all" :key="s.value" :value="s.value" as-child>
                  <SlotTile
                    :use="SlotTileUse.Choice"
                    :name="s.name"
                    :when="s.when"
                    :empty="s.empty"
                  >
                    <template v-if="!s.empty" #shot><span :style="pic(i)" /></template>
                  </SlotTile>
                </RadioGroupItem>
              </SlotTiles>
            </ChoiceGroup>
            <ActionBar>
              <Button :icon="History">Carica</Button>
              <Button :icon="Save">Salva</Button>
            </ActionBar>
          </QuickMenu>
        </div>
        <span :class="cap"
          >«Tutti gli slot»: la griglia scorre, Carica e Salva nella barra d’azione fissa in
          fondo</span
        >
      </div>

      <div :class="ex">
        <div :class="side" :style="wh(780, 360)">
          <div :class="sideGame" :style="{ right: '300px' }">
            <div :style="[game, { aspectRatio: '3 / 2', width: '100%' }]" />
          </div>
          <QuickMenu :form="QuickMenuForm.Side">
            <ToolTiles :columns="ToolTilesColumns.Four" aria-label="Strumenti">
              <ToolTile :icon="Camera" label="Cattura" />
              <ToolTile :icon="VolumeX" label="Muto" :pressed="false" />
              <ToolTile :icon="ArrowDownUp" label="Scambia" pressed />
              <ToolTile :icon="Ellipsis" label="Altro" />
            </ToolTiles>
            <QuickMenuActions tiles>
              <QuickMenuTile :icon="History" label="Carica" note="Slot 1" />
              <QuickMenuTile :icon="Save" label="Salva" note="Slot 1" />
            </QuickMenuActions>
            <Button :emphasis="ButtonEmphasis.High" :icon="Play">Riprendi</Button>
          </QuickMenu>
        </div>
        <span :class="cap">In orizzontale: pannello laterale da 300; «Riprendi» in fondo</span>
      </div>
    </div>
  </section>

  <section v-if="is(KitDensity.Tv)" :class="block">
    <h3 :class="head">TV · il primo livello sta nello schermo</h3>
    <div :class="ex">
      <div :class="stage" :style="[game, w(1600)]">
        <QuickMenu :form="QuickMenuForm.Wide" title="Dual Screen Tales">
          <QuickMenuSection v-slot="{ titleId }" title="Salvataggi rapidi">
            <QuickMenuSaves>
              <ChoiceGroup v-model="slot" :aria-labelledby="titleId" as-child>
                <SlotTiles :form="SlotTilesForm.Strip">
                  <RadioGroupItem v-for="(s, i) in strip" :key="s.value" :value="s.value" as-child>
                    <SlotTile
                      :use="SlotTileUse.Choice"
                      :name="s.name"
                      :when="s.when"
                      :empty="s.empty"
                    >
                      <template v-if="!s.empty" #shot><span :style="pic(i)" /></template>
                    </SlotTile>
                  </RadioGroupItem>
                </SlotTiles>
              </ChoiceGroup>
              <QuickMenuActions>
                <Button :icon="History">Carica dallo slot 2</Button>
                <Button :icon="Save">Salva nello slot 2</Button>
              </QuickMenuActions>
            </QuickMenuSaves>
          </QuickMenuSection>
          <QuickMenuSection v-slot="{ titleId }" title="Strumenti">
            <ToolTiles :columns="ToolTilesColumns.Five" low :aria-labelledby="titleId">
              <ToolTile :icon="Camera" label="Cattura schermata" />
              <ToolTile :icon="VolumeX" label="Muto" pressed />
              <ToolTile :icon="ArrowDownUp" label="Scambia gli schermi" :pressed="false" />
              <ToolTile :icon="Monitor" label="Schermi e immagine" />
              <ToolTile :icon="RefreshCw" label="Riavvia il gioco" />
            </ToolTiles>
          </QuickMenuSection>
          <QuickMenuFoot>
            <Button :icon="Power">Chiudi il gioco</Button>
            <ButtonBar label="Tasti">
              <ButtonHint><Kbd :shape="KbdShape.Face">A</Kbd><span>Scegli</span></ButtonHint>
            </ButtonBar>
            <Button :emphasis="ButtonEmphasis.High" :icon="Play" data-nav-focus
              >Riprendi il gioco<Kbd :shape="KbdShape.Face" :tone="KbdTone.OnAccent">B</Kbd></Button
            >
          </QuickMenuFoot>
        </QuickMenu>
      </div>
      <span :class="cap"
        >Forma larga: gli slot e, accanto, Carica e Salva in colonna; strumenti bassi; «Riprendi il
        gioco» ultima col focus iniziale</span
      >
    </div>
  </section>
</template>
