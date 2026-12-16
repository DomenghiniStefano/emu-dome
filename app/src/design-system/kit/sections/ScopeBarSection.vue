<script setup lang="ts">
// Kit «ScopeBar» (project/components/ScopeBar/preview.html, DS v2.1): the level at the top of the
// Settings with the Segmented's look, two levels from the Settings, three from a game, «Solo le
// modificate», the phone and TV, and the row that takes its place when no row is saved per console
// or per game. Fake data; each sample only at its own density, the one chosen at the top of the
// page. In TV `step` (L2 / R2, wired by the screen) is tried with the two buttons under the bar.
import { reactive, ref } from 'vue'
import { Button, ButtonSize } from '@/design-system/components/button'
import { ScopeBar, type ScopeLevel } from '@/design-system/components/scope-bar'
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
const w = (px: number) => ({ width: `${px}px` })

const consoles = [
  { value: 'gba', label: 'Game Boy Advance', short: 'GBA' },
  { value: 'nds', label: 'Nintendo DS', short: 'DS' },
  { value: '3ds', label: 'Nintendo 3DS', short: '3DS' },
]
const game = 'La leggenda delle sette lune: edizione speciale del decimo anniversario'
const two: ScopeLevel[] = [
  { value: 'global', name: 'Tutti i giochi', hint: 'Il valore di partenza per ogni gioco' },
  { value: 'console', name: 'Console', hint: 'Solo i giochi GBA', consoles },
]
const three: ScopeLevel[] = [
  {
    value: 'global',
    name: 'Tutti i giochi',
    short: 'Tutti',
    hint: 'Il valore di partenza per ogni gioco',
  },
  { value: 'console', name: 'Console', hint: 'Solo i giochi DS', consoles },
  { value: 'game', name: 'Questo gioco', short: 'Gioco', hint: game },
]
const s = reactive({
  a: 'global',
  aConsole: 'gba',
  b: 'game',
  bConsole: 'nds',
  bOnly: true,
  c: 'game',
  d: 'console',
  dConsole: 'nds',
  only: false,
})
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
          filter
          :levels="two"
          note="Cambi il valore di partenza. Le console e i giochi con un valore proprio lo tengono."
          :style="w(680)"
        />
        <span :class="cap"
          >Due livelli: Tutti i giochi e una console; il nome della console è un Select in linea che
          apre l’elenco delle console</span
        >
      </div>
      <div :class="ex">
        <ScopeBar
          v-model="s.b"
          v-model:console="s.bConsole"
          v-model:changed-only="s.bOnly"
          filter
          :levels="three"
          :note="`Cambi solo «${game}». Le righe con «Modificato» sono diverse dai giochi DS; le altre li seguono.`"
          :style="w(680)"
        />
        <span :class="cap"
          >Tre livelli, aperto da un gioco: il nome lungo si taglia nella card, intero nella nota;
          solo le modificate</span
        >
      </div>
    </div>
    <h3 :class="head">Quando non c’è (ed-scope--none)</h3>
    <div :class="row">
      <div :class="ex">
        <ScopeBar :levels="[]" :style="w(720)" />
        <span :class="cap"
          >Nessuna riga della pagina si salva per console o per gioco (Tema, Lingua): al posto della
          barra, nello stesso punto, la riga che vale per tutta l’app</span
        >
      </div>
      <div :class="ex">
        <ScopeBar v-model:changed-only="s.only" :levels="[]" filter :style="w(720)" />
        <span :class="cap"
          >Con righe che possono essere «Modificato» (Generale, Accessibilità): il filtro resta, a
          destra della nota</span
        >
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
            v-model:console="s.bConsole"
            v-model:changed-only="s.only"
            filter
            :levels="three"
            note="Le righe «Modificato» non seguono i giochi DS."
          />
        </div>
        <span :class="cap"
          >Un Segmented a tutta larghezza con nomi corti; la nota sta in una riga; il filtro va in
          fondo</span
        >
      </div>
      <div :class="ex">
        <div :class="phone"><ScopeBar :levels="[]" /></div>
        <span :class="cap"
          >Telefono: la stessa riga, così la prima impostazione parte più in alto</span
        >
      </div>
      <div :class="ex">
        <div :class="phone"><ScopeBar v-model:changed-only="s.only" :levels="[]" filter /></div>
        <span :class="cap">Telefono: il filtro va sotto la nota, come nella barra</span>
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
          v-model:changed-only="s.only"
          filter
          :levels="three"
          note="Cambi solo i giochi DS. Le righe con «Modificato» sono diverse da «Tutti i giochi»."
          :style="w(1100)"
        />
        <div :class="keys">
          <Button :size="ButtonSize.Small" @click="tv?.step(-1)">L2</Button>
          <Button :size="ButtonSize.Small" @click="tv?.step(1)">R2</Button>
        </div>
        <span :class="cap"
          >Resta in cima mentre le righe scorrono; L2 e R2 cambiano livello (qui i due pulsanti); A
          sul livello Console apre l’elenco delle console</span
        >
      </div>
    </div>
  </section>
</template>
