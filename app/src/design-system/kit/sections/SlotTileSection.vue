<script setup lang="ts">
// Kit «SlotTile» (project/components/SlotTile/preview.html), block by block: the Saves' grid and
// the quick menu's row (slot chosen, Automatico chosen, an empty slot chosen, a slot the core
// cannot load, the status after a save, «Tutti gli slot»). Fake data; each sample only at its own
// density, the one chosen at the top of the page. Hover cannot be drawn at rest; the focus with
// `?nav` and `data-nav-focus`.
import { ref } from 'vue'
import { Ellipsis, History, Save, Undo2 } from '@lucide/vue'
import { RadioGroupItem } from 'reka-ui'
import { Badge, BadgeTone } from '@/design-system/components/badge'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { ChoiceGroup } from '@/design-system/components/card'
import { FieldNote, NoteTone } from '@/design-system/components/field'
import { Link, LinkPlacement } from '@/design-system/components/link'
import {
  QuickMenu,
  QuickMenuActions,
  QuickMenuSection,
  QuickMenuShort,
  QuickMenuStatus,
} from '@/design-system/components/quick-menu'
import {
  SlotTile,
  SlotTiles,
  SlotTilesForm,
  SlotTileUse,
} from '@/design-system/components/slot-tile'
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
const w = (px: number) => ({ width: `${px}px` })
const game = {
  background: 'linear-gradient(135deg, var(--cover-1), var(--cover-3) 55%, var(--cover-2))',
}
// Moments of the game: the cover colours at four angles (no literal colour in the Kit).
const shots = [45, 135, 225, 315].map(
  deg => `linear-gradient(${deg}deg, var(--cover-1), var(--cover-2) 60%, var(--cover-3))`,
)
const pic = (i: number) => ({ background: shots[i % shots.length] })

const saves = [
  { name: 'Automatico', when: 'Oggi, 18:32', quick: true },
  { name: 'Slot 1', when: 'Ieri, 22:10' },
  { name: 'Slot 2', when: '3 nov, 09:05', warning: 'Potrebbe non caricarsi' },
  { name: 'Slot 3', when: '1 nov, 14:47' },
  { name: 'Slot 4', when: 'Oggi, 18:40', none: true },
  { name: 'Slot 5', when: 'Oggi, 18:44' },
]
const strip: { value: string; name: string; when?: string; empty?: boolean; warning?: string }[] = [
  { value: 'auto', name: 'Automatico', when: 'Oggi, 19:20' },
  { value: '1', name: 'Slot 1', when: 'Ieri, 17:30' },
  // Chosen and with a warning: the warning on the chosen fill, in the three themes.
  { value: '2', name: 'Slot 2', when: 'Oggi, 16:30', warning: 'Potrebbe non caricarsi' },
  { value: '3', name: 'Slot 3', empty: true },
  { value: '4', name: 'Slot 4', empty: true },
]
const chosen = ref('2')
const auto = ref('auto')
const empty = ref('3')
const blocked = ref('2')
const panel = ref('2')
const all: typeof strip = [
  ...strip,
  ...[5, 6, 7].map(n => ({ value: `${n}`, name: `Slot ${n}`, empty: true })),
]
</script>

<template>
  <section :class="block">
    <h3 :class="head">
      {{
        is(KitDensity.Desktop)
          ? 'Nei Salvataggi · Scrivania'
          : is(KitDensity.Touch)
            ? 'Nei Salvataggi · Telefono · data-density="touch"'
            : 'Nei Salvataggi · TV · data-layout="tv"'
      }}
    </h3>
    <div :class="ex">
      <SlotTiles :style="w(is(KitDensity.Desktop) ? 820 : is(KitDensity.Touch) ? 360 : 1100)">
        <SlotTile
          v-for="(s, i) in saves"
          :key="s.name"
          :name="s.name"
          :when="s.when"
          :warning="s.warning"
        >
          <template v-if="!s.none" #shot><span :style="pic(i)" /></template>
          <template v-if="s.quick" #badge><Badge :tone="BadgeTone.Cover">Rapido</Badge></template>
          <template #actions>
            <Button
              :size="ButtonSize.Small"
              :icon="History"
              :aria-label="`Carica: ${s.name}`"
              :data-nav-focus="is(KitDensity.Tv) && i === 0 ? '' : undefined"
              >Carica</Button
            >
            <Button :size="ButtonSize.Small" :icon="Ellipsis" :label="`Altre azioni: ${s.name}`" />
          </template>
        </SlotTile>
        <SlotTile name="Slot 6" empty />
      </SlotTiles>
      <span :class="cap"
        >Una card per slot: l’immagine del momento 3:2, il nome, quando; senza immagine il segno del
        salvataggio; vuoto il pozzo col più; «Potrebbe non caricarsi» col triangolo</span
      >
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Nel menu rapido</h3>
    <div :class="row">
      <div :class="ex">
        <div :class="stage" :style="[game, is(KitDensity.Touch) ? w(360) : {}]">
          <div :class="scrim" />
          <div :class="over">
            <QuickMenu :style="is(KitDensity.Desktop) ? w(600) : {}">
              <QuickMenuSection title="Salvataggi rapidi">
                <ChoiceGroup v-model="chosen" aria-label="Salvataggi rapidi" as-child>
                  <SlotTiles :form="SlotTilesForm.Strip">
                    <RadioGroupItem
                      v-for="(s, i) in strip"
                      :key="s.value"
                      :value="s.value"
                      as-child
                    >
                      <SlotTile
                        :use="SlotTileUse.Choice"
                        :name="s.name"
                        :when="s.when"
                        :empty="s.empty"
                        :warning="s.warning"
                      >
                        <template v-if="!s.empty" #shot><span :style="pic(i)" /></template>
                      </SlotTile>
                    </RadioGroupItem>
                  </SlotTiles>
                </ChoiceGroup>
                <QuickMenuActions>
                  <Button :icon="History"
                    ><span>Carica <QuickMenuShort>dallo slot 2</QuickMenuShort></span></Button
                  >
                  <Button :icon="Save"
                    ><span>Salva <QuickMenuShort>nello slot 2</QuickMenuShort></span></Button
                  >
                </QuickMenuActions>
                <QuickMenuStatus text="Salvato nello slot 2">
                  <Button :emphasis="ButtonEmphasis.Low" :size="ButtonSize.Small" :icon="Undo2"
                    >Annulla il salvataggio</Button
                  >
                </QuickMenuStatus>
                <template #link>
                  <Link :placement="LinkPlacement.Standalone">Tutti gli slot</Link>
                </template>
              </QuickMenuSection>
            </QuickMenu>
          </div>
        </div>
        <span :class="cap"
          >Slot 2 scelto, la spunta concentrica; dopo il salvataggio l’esito con «Annulla»</span
        >
      </div>

      <div v-if="is(KitDensity.Desktop)" :class="ex">
        <div :class="stage" :style="game">
          <div :class="scrim" />
          <div :class="over">
            <QuickMenu :style="w(600)">
              <QuickMenuSection v-slot="{ titleId }" title="Salvataggi rapidi">
                <ChoiceGroup v-model="auto" :aria-labelledby="titleId" as-child>
                  <SlotTiles :form="SlotTilesForm.Strip">
                    <RadioGroupItem
                      v-for="(s, i) in strip"
                      :key="s.value"
                      :value="s.value"
                      as-child
                    >
                      <SlotTile
                        :use="SlotTileUse.Choice"
                        :name="s.name"
                        :when="s.when"
                        :empty="s.empty"
                        :warning="s.warning"
                      >
                        <template v-if="!s.empty" #shot><span :style="pic(i)" /></template>
                      </SlotTile>
                    </RadioGroupItem>
                  </SlotTiles>
                </ChoiceGroup>
                <QuickMenuActions>
                  <Button class="col-span-full">Carica dallo slot automatico</Button>
                </QuickMenuActions>
                <FieldNote
                  >Lo slot automatico si aggiorna da solo: si salva lì solo in
                  automatico.</FieldNote
                >
              </QuickMenuSection>
            </QuickMenu>
          </div>
        </div>
        <span :class="cap">Automatico scelto: solo «Carica», a tutta larghezza, e la nota</span>
      </div>

      <div v-if="is(KitDensity.Desktop)" :class="ex">
        <div :class="stage" :style="game">
          <div :class="scrim" />
          <div :class="over">
            <QuickMenu :style="w(600)">
              <QuickMenuSection v-slot="{ titleId }" title="Salvataggi rapidi">
                <ChoiceGroup v-model="empty" :aria-labelledby="titleId" as-child>
                  <SlotTiles :form="SlotTilesForm.Strip">
                    <RadioGroupItem
                      v-for="(s, i) in strip"
                      :key="s.value"
                      :value="s.value"
                      as-child
                    >
                      <SlotTile
                        :use="SlotTileUse.Choice"
                        :name="s.name"
                        :when="s.when"
                        :empty="s.empty"
                        :warning="s.warning"
                      >
                        <template v-if="!s.empty" #shot><span :style="pic(i)" /></template>
                      </SlotTile>
                    </RadioGroupItem>
                  </SlotTiles>
                </ChoiceGroup>
                <QuickMenuActions>
                  <Button disabled>Slot 3 vuoto</Button>
                  <Button>Salva nello slot 3</Button>
                </QuickMenuActions>
              </QuickMenuSection>
            </QuickMenu>
          </div>
        </div>
        <span :class="cap"
          >Slot vuoto scelto: «Slot 3 vuoto» al posto di «Carica», non disponibile</span
        >
      </div>

      <div v-if="is(KitDensity.Desktop)" :class="ex">
        <div :class="stage" :style="game">
          <div :class="scrim" />
          <div :class="over">
            <QuickMenu :style="w(600)">
              <QuickMenuSection v-slot="{ titleId }" title="Salvataggi rapidi">
                <ChoiceGroup v-model="blocked" :aria-labelledby="titleId" as-child>
                  <SlotTiles :form="SlotTilesForm.Strip">
                    <RadioGroupItem
                      v-for="(s, i) in strip"
                      :key="s.value"
                      :value="s.value"
                      as-child
                    >
                      <SlotTile
                        :use="SlotTileUse.Choice"
                        :name="s.name"
                        :when="s.when"
                        :empty="s.empty"
                        :warning="s.warning"
                      >
                        <template v-if="!s.empty" #shot><span :style="pic(i)" /></template>
                      </SlotTile>
                    </RadioGroupItem>
                  </SlotTiles>
                </ChoiceGroup>
                <QuickMenuActions>
                  <Button disabled aria-describedby="kit-slot-blocked">Carica dallo slot 2</Button>
                  <Button>Salva nello slot 2</Button>
                </QuickMenuActions>
                <FieldNote id="kit-slot-blocked" :tone="NoteTone.Warning"
                  >Il caricamento è disattivato per questo gioco: con Vulkan l’emulatore 3DS si
                  blocca quando carica lo stato di un homebrew. Puoi comunque salvare.</FieldNote
                >
              </QuickMenuSection>
            </QuickMenu>
          </div>
        </div>
        <span :class="cap"
          >L’emulatore non può caricare: «Carica» non disponibile col perché; si può salvare</span
        >
      </div>

      <div v-if="!is(KitDensity.Touch)" :class="ex">
        <div :class="stage" :style="game">
          <div :class="scrim" />
          <div :class="over">
            <QuickMenu :style="is(KitDensity.Desktop) ? w(600) : {}">
              <QuickMenuSection v-slot="{ titleId }" title="Tutti gli slot">
                <ChoiceGroup v-model="panel" :aria-labelledby="titleId" as-child>
                  <SlotTiles :form="SlotTilesForm.Panel">
                    <RadioGroupItem v-for="(s, i) in all" :key="s.value" :value="s.value" as-child>
                      <SlotTile
                        :use="SlotTileUse.Choice"
                        :name="s.name"
                        :when="s.when"
                        :empty="s.empty"
                        :warning="s.warning"
                      >
                        <template v-if="!s.empty" #shot><span :style="pic(i)" /></template>
                      </SlotTile>
                    </RadioGroupItem>
                  </SlotTiles>
                </ChoiceGroup>
                <QuickMenuActions>
                  <Button>Carica dallo slot 2</Button>
                  <Button>Salva nello slot 2</Button>
                </QuickMenuActions>
              </QuickMenuSection>
            </QuickMenu>
          </div>
        </div>
        <span :class="cap"
          >«Tutti gli slot» nel pannello: quattro colonne (TV sei), le azioni sotto</span
        >
      </div>
    </div>
  </section>
</template>
