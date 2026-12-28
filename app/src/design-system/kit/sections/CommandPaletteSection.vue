<script setup lang="ts">
// Kit «CommandPalette» (project/components/CommandPalette/preview.html): the panel at rest over
// its veil (results with the found part in bold, a setting's value, no results), the phone's full
// screen, TV with the keys' bar. The open dialog (Ctrl K) is the same panel under Reka's Dialog.
// Each sample only at its own density. Fake data. On the desktop a button opens it as the
// dialog, for the controller's round (scripts/headless/kit-nav.mjs).
import { ref } from 'vue'
import { FolderOpen, Monitor, Play, Save, Search, Settings, SlidersHorizontal } from '@lucide/vue'
import { Button } from '@/design-system/components/button'
import {
  CommandPalette,
  CommandPalettePanel,
  PaletteGroup,
  type PaletteItem,
} from '@/design-system/components/command-palette'
import { CoverSize, GameCover } from '@/design-system/components/game-cover'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-lg font-mono text-caption text-ink-faint'
// The veil over a page, as the open search lies on it.
const veil = 'relative flex flex-col items-center overflow-hidden rounded-lg bg-scrim py-10'
// A game's lead: the cover's thumbnail, as the card draws it (`ed-cover--thumb`, colour #3d4a6d).
const THUMB_TITLE = 'Pocket Quest'
const THUMB_COLOR = '#3d4a6d'
const size = (w: number, h?: number) => ({ width: `${w}px`, height: h ? `${h}px` : undefined })

const pocket: PaletteItem[] = [
  { id: 'g1', group: PaletteGroup.Games, title: 'Pocket Quest Advance', sub: 'Game Boy Advance' },
  { id: 'g2', group: PaletteGroup.Games, title: 'Pocket Quest DX', sub: 'Game Boy Color' },
  {
    id: 'a1',
    group: PaletteGroup.Actions,
    title: 'Riprendi Pocket Quest Advance',
    sub: 'Dall’ultimo salvataggio',
    icon: Play,
  },
  {
    id: 's1',
    group: PaletteGroup.Settings,
    title: 'Impostazioni di Pocket Quest Advance',
    sub: 'Scheda del gioco',
    icon: Settings,
  },
]
const effect: PaletteItem[] = [
  {
    id: 's1',
    group: PaletteGroup.Settings,
    title: 'Effetto schermo',
    sub: 'Impostazioni › Video',
    value: 'CRT curvo',
    icon: Monitor,
  },
  {
    id: 's2',
    group: PaletteGroup.Settings,
    title: 'Effetto schermo per Pocket Quest Advance',
    sub: 'Scheda del gioco',
    icon: Settings,
  },
  {
    id: 'a1',
    group: PaletteGroup.Actions,
    title: 'Scegli un effetto dello schermo…',
    sub: 'Apre l’elenco degli effetti',
    icon: SlidersHorizontal,
  },
]
const q1 = ref('Pocket')
const q2 = ref('Effetto')
const q3 = ref('Astro Pilota')
const go = () => {}
const open = ref(false)
const q4 = ref('Pocket')
// Ridisegno 27: frame r06-x01 (the search over the game) and r13-x02 (nothing found).
const slot: PaletteItem[] = [
  {
    id: 'a1',
    group: PaletteGroup.Actions,
    title: 'Carica dallo slot rapido',
    keys: ['F4'],
    icon: FolderOpen,
  },
  {
    id: 'a2',
    group: PaletteGroup.Actions,
    title: 'Salva nello slot rapido',
    keys: ['F1'],
    icon: Save,
  },
  {
    id: 's1',
    group: PaletteGroup.Settings,
    title: 'Conferma prima di eliminare',
    sub: 'A gioco chiuso, in Impostazioni › Generale',
    value: 'Disattivo',
    icon: Settings,
    disabled: true,
  },
]
const near: PaletteItem[] = [
  {
    id: 's1',
    group: PaletteGroup.Suggestions,
    title: 'Sincronizzazione verticale',
    sub: 'Impostazioni › Video',
    value: 'Attivo',
    icon: Settings,
  },
]
const q5 = ref('slot')
const q6 = ref('tearing')
</script>

<template>
  <section v-if="kit.density === KitDensity.Desktop" :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <div :class="veil" :style="size(680)">
          <CommandPalettePanel v-model:query="q1" :items="pocket" @open="go" @close="go">
            <template #lead
              ><GameCover :title="THUMB_TITLE" :color="THUMB_COLOR" :size="CoverSize.Thumb"
            /></template>
          </CommandPalettePanel>
        </div>
        <span :class="cap"
          >Il pannello (512) in alto al centro, sopra il velo. Risultati per gruppo, la parte
          trovata in grassetto, il risultato attivo con l’anello interno; in fondo i tasti</span
        >
      </div>
      <div :class="ex">
        <div :class="veil" :style="size(680)">
          <CommandPalettePanel v-model:query="q2" :items="effect" @open="go" @close="go" />
        </div>
        <span :class="cap"
          >Le impostazioni dicono dove stanno («Impostazioni › Video») e il valore attuale</span
        >
      </div>
      <div :class="ex">
        <div :class="veil" :style="size(680)">
          <CommandPalettePanel v-model:query="q3" :items="[]" @open="go" @close="go" />
        </div>
        <span :class="cap">Nessun risultato: cosa si può cercare; resta solo Esc</span>
      </div>
      <div :class="ex">
        <Button :icon="Search" @click="open = true">Apri la ricerca</Button>
        <CommandPalette
          v-model:open="open"
          v-model:query="q4"
          :items="pocket"
          @open-item="open = false"
        />
        <span :class="cap">Aperta (Ctrl K): lo stesso pannello nel Dialog</span>
      </div>
      <!-- Ridisegno 27: frames r06-x01 (unavailable here, an action's keys), r13-x02 (near misses). -->
      <div :class="ex">
        <div :class="veil" :style="size(680)">
          <CommandPalettePanel v-model:query="q5" :items="slot" @open="go" @close="go" />
        </div>
        <span :class="cap"
          >Dal menu rapido: un risultato che qui non si sceglie è spento col perché; le azioni
          mostrano i loro tasti</span
        >
      </div>
      <div :class="ex">
        <div :class="veil" :style="size(680)">
          <CommandPalettePanel v-model:query="q6" :items="near" @open="go" @close="go" />
        </div>
        <span :class="cap">Nessun risultato, con «Forse cercavi» sotto</span>
      </div>
    </div>
  </section>
  <section v-if="kit.density === KitDensity.Touch" :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="ex">
      <div
        class="flex overflow-hidden rounded-2xl border border-outline-variant"
        :style="size(360, 520)"
      >
        <CommandPalettePanel v-model:query="q1" :items="pocket" @open="go" @close="go">
          <template #lead
            ><GameCover :title="THUMB_TITLE" :color="THUMB_COLOR" :size="CoverSize.Thumb"
          /></template>
        </CommandPalettePanel>
      </div>
      <span :class="cap"
        >A tutto schermo: la freccia indietro chiude; niente tasti e niente cursore: il risultato si
        tocca</span
      >
    </div>
    <div :class="ex">
      <div
        class="flex overflow-hidden rounded-2xl border border-outline-variant"
        :style="size(360, 520)"
      >
        <CommandPalettePanel v-model:query="q4" :items="[]" @open="go" @close="go" />
      </div>
      <span :class="cap"
        >Ridisegno 2: sul fondo della pagina; ed-appbar__back tonale 44 «Chiudi la ricerca», campo a
        pillola 48 (lente 20, testo 16); gruppi 15/600 e righe 64 (risultati sopra); nessun
        risultato: ed-empty--compact, l’illustrazione (Domì) arriva con R2-04 nello slot `empty`.
        Confronta a02-* della ricerca</span
      >
    </div>
  </section>
  <section v-if="kit.density === KitDensity.Tv" :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="ex">
      <div :class="veil" :style="size(1392, 900)">
        <CommandPalettePanel v-model:query="q1" :items="pocket" @open="go" @close="go">
          <template #lead
            ><GameCover :title="THUMB_TITLE" :color="THUMB_COLOR" :size="CoverSize.Thumb"
          /></template>
        </CommandPalettePanel>
      </div>
      <span :class="cap"
        >Y apre la ricerca; si scrive con la tastiera del sistema; la croce sceglie il risultato. I
        tasti li mostra la ButtonBar in fondo allo schermo, come per un Dialog</span
      >
    </div>
  </section>
</template>
