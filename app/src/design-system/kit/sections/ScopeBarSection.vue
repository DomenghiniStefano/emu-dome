<script setup lang="ts">
// Ridisegno 2 · 03: the package's ScopeBar (DS.md «ScopeBar»; frames a11-222, a11-223, a11-207,
// a11-208 desktop, a11-025, a11-026, a11-205, a11-206 phone, a11-042, a11-224, a11-225 TV):
// «Valgono per · Tutti i giochi · <Console ⌄> · Un gioco ⌄», «Mostra solo le modificate», the
// pickers (the consoles' list or sheet, a stand-in game picker in the `#game` slot), and the row
// that takes its place when no row is saved per console or per game. Fake data; each sample only
// at its own density, the one chosen at the top of the page. In TV `step` (L2 / R2, wired by the
// screen) is tried with the two buttons under the bar.
import { reactive, ref } from 'vue'
import { Button, ButtonSize } from '@/design-system/components/button'
import { List, ListItem } from '@/design-system/components/list'
import { ScopeBar, ScopeKind } from '@/design-system/components/scope-bar'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()
const is = (density: KitDensity) => kit.density === density

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-xl font-mono text-caption text-ink-faint'
const phone = 'box-border w-90 rounded-lg border border-outline-variant bg-surface p-4'
const keys = 'flex gap-2'
const picker = 'w-xs'
const w = (px: number) => ({ width: `${px}px` })

const consoles = [
  { value: 'gb', label: 'Game Boy', short: 'GB' },
  { value: 'gbc', label: 'Game Boy Color', short: 'GBC' },
  { value: 'gba', label: 'Game Boy Advance', short: 'GBA' },
  { value: 'nds', label: 'Nintendo DS', short: 'DS' },
]
const games = [
  { name: 'Pocket Quest Advance', console: 'gba' },
  { name: 'Dual Screen Tales', console: 'nds' },
  { name: 'Star Pilot', console: 'gba' },
]
const s = reactive({
  a: ScopeKind.Console as ScopeKind,
  aConsole: 'gba',
  aGame: undefined as string | undefined,
  b: ScopeKind.Game as ScopeKind,
  bConsole: 'gba',
  c: ScopeKind.Console as ScopeKind,
  cConsole: 'gba',
  cGame: undefined as string | undefined,
  d: ScopeKind.Console as ScopeKind,
  dConsole: 'gba',
  dGame: undefined as string | undefined,
  only: false,
})
type Key = 'a' | 'c' | 'd'
function pick(key: Key, g: (typeof games)[number], close: () => void) {
  s[`${key}Game`] = g.name
  s[`${key}Console`] = g.console
  close()
}
const tv = ref<{ step: (dir: -1 | 1) => boolean } | null>(null)
</script>

<template>
  <section v-if="is(KitDensity.Desktop)" :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <ScopeBar
          v-model="s.a"
          v-model:console="s.aConsole"
          v-model:changed-only="s.only"
          :consoles="consoles"
          :game="s.aGame"
          filter
          :style="w(680)"
        >
          <template #game="{ close }">
            <List :class="picker">
              <ListItem
                v-for="g in games"
                :key="g.name"
                :title="g.name"
                @click="pick('a', g, close)"
              />
            </List>
          </template>
        </ScopeBar>
        <span :class="cap"
          >Console scelta: premi di nuovo per l’elenco; «Un gioco» sceglie e apre la scelta del
          gioco (qui un elenco finto al posto di quello della schermata)</span
        >
      </div>
      <div :class="ex">
        <ScopeBar
          v-model="s.b"
          v-model:console="s.bConsole"
          :consoles="consoles"
          game="La leggenda delle sette lune: edizione speciale"
          note="Le righe mostrano i valori di questo gioco."
          :style="w(680)"
        />
        <span :class="cap"
          >Gioco scelto: la console è la sua, senza freccia; il nome va a capo</span
        >
      </div>
    </div>
    <h3 :class="head">Quando non c’è (ed-scope--none)</h3>
    <div :class="row">
      <div :class="ex">
        <ScopeBar :kinds="[]" :style="w(720)" />
        <span :class="cap">Nessuna riga della pagina si salva per console o per gioco</span>
      </div>
      <div :class="ex">
        <ScopeBar v-model:changed-only="s.only" :kinds="[]" filter :style="w(720)" />
        <span :class="cap">Con righe che possono essere «Modificato»: il filtro resta</span>
      </div>
    </div>
  </section>

  <section v-if="is(KitDensity.Touch)" :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="row">
      <div :class="ex">
        <div :class="phone">
          <ScopeBar
            v-model="s.c"
            v-model:console="s.cConsole"
            v-model:changed-only="s.only"
            :consoles="consoles"
            :game="s.cGame"
            filter
          >
            <template #game="{ close }">
              <List>
                <ListItem
                  v-for="g in games"
                  :key="g.name"
                  :title="g.name"
                  @click="pick('c', g, close)"
                />
              </List>
            </template>
          </ScopeBar>
        </div>
        <span :class="cap"
          >Nomi corti, a capo e mai i puntini; la console scelta apre il foglio con le console, «Un
          gioco» il foglio dei giochi; il filtro va in fondo</span
        >
      </div>
      <div :class="ex">
        <div :class="phone"><ScopeBar v-model:changed-only="s.only" :kinds="[]" filter /></div>
        <span :class="cap">Telefono: il filtro va sotto la nota</span>
      </div>
    </div>
  </section>

  <section v-if="is(KitDensity.Tv)" :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="row">
      <div :class="ex">
        <ScopeBar
          ref="tv"
          v-model="s.d"
          v-model:console="s.dConsole"
          :consoles="consoles"
          :game="s.dGame"
          :style="w(1100)"
        >
          <template #game="{ close }">
            <List :class="picker">
              <ListItem
                v-for="g in games"
                :key="g.name"
                :title="g.name"
                @click="pick('d', g, close)"
              />
            </List>
          </template>
        </ScopeBar>
        <div :class="keys">
          <Button :size="ButtonSize.Small" @click="tv?.step(-1)">L2</Button>
          <Button :size="ButtonSize.Small" @click="tv?.step(1)">R2</Button>
        </div>
        <span :class="cap"
          >Resta in cima mentre le righe scorrono; A come il tocco; L2 e R2 cambiano livello senza
          aprire (qui i due pulsanti)</span
        >
      </div>
    </div>
  </section>
</template>
