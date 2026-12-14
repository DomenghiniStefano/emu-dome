<script setup lang="ts">
// Kit «ButtonBar» (project/components/ButtonBar/preview.html): the TV bars of the card, the quick
// menu's foot on the desktop, the phone with a controller; then the forms the README and bundle.css
// add (over the game, over a veil, in a column) and the connected controller's glyphs, which
// lib/padGlyphs.ts names and Kbd draws. Each sample only at its own density, the one chosen at the
// top of the page. The stages' sizes are the card's.
import type { Component } from 'vue'
import { ChevronLeft, ChevronRight, Circle, MoveHorizontal, Play, Power } from '@lucide/vue'
import { Square, Triangle, X } from '@lucide/vue'
import { ButtonBar, ButtonBarForm, ButtonHint } from '@/design-system/components/buttonbar'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { Kbd, KbdRow, KbdShape, KbdTone } from '@/design-system/components/kbd'
import { useI18n } from '@/i18n/typed'
import type { PadFamily } from '@/emu'
import { actionPos, padGlyph, type PadAction, type PadShape } from '@/lib/padGlyphs'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()
const tv = () => kit.density === KitDensity.Tv

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-lg font-mono text-caption text-ink-faint'
const tvFrame = 'rounded-lg border border-outline-variant'
const foot = 'flex items-center gap-4 rounded-lg border border-outline-variant bg-surface px-4 py-3'
const { Face, Shoulder, Dpad } = KbdShape
const wide = { width: '1392px' }

const { t } = useI18n()

// The connected controller's glyphs (what TvGlyph did): PlayStation's shapes as icons, the others'
// letters and names as text.
const SHAPES: Record<PadShape, Component> = {
  cross: X,
  circle: Circle,
  square: Square,
  triangle: Triangle,
  left: ChevronLeft,
  right: ChevronRight,
}
const FAMILIES: (PadFamily | null)[] = ['xbox', 'playstation', 'switch', null]
const ACTIONS: { action: PadAction; label: string }[] = [
  { action: 'confirm', label: 'Gioca' },
  { action: 'more', label: 'Dettagli del gioco' },
  { action: 'search', label: 'Cerca' },
  { action: 'back', label: 'Indietro' },
]
/** A hint's key as Kbd takes it: an icon with its name, or the printed letter or name. */
function key(family: PadFamily | null, action: PadAction) {
  const g = padGlyph(family, actionPos(action, 'right'))
  return 'shape' in g ? { icon: SHAPES[g.shape], label: g.shape, text: '' } : { text: t(g.key) }
}
const rows = FAMILIES.map(family => ({
  family: family ?? 'nessun controller',
  hints: ACTIONS.map(a => ({ ...a, key: key(family, a.action) })),
}))
</script>

<template>
  <section v-if="tv()" :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div class="flex flex-col gap-6">
      <div :class="ex">
        <div :class="tvFrame" :style="wide">
          <ButtonBar label="Tasti">
            <ButtonHint><Kbd :shape="Face">A</Kbd><span>Gioca</span></ButtonHint>
            <ButtonHint><Kbd :shape="Face">X</Kbd><span>Dettagli del gioco</span></ButtonHint>
            <ButtonHint><Kbd :shape="Face">Y</Kbd><span>Cerca</span></ButtonHint>
          </ButtonBar>
        </div>
        <span :class="cap"
          >Libreria, focus su una copertina: B non c’è perché la Libreria è la radice; L / R sono
          già sulle schede</span
        >
      </div>
      <div :class="ex">
        <div :class="tvFrame" :style="wide">
          <ButtonBar label="Tasti">
            <ButtonHint><Kbd :shape="Face">A</Kbd><span>Apri</span></ButtonHint>
            <ButtonHint><Kbd :shape="Face">B</Kbd><span>Torna al contenuto</span></ButtonHint>
          </ButtonBar>
        </div>
        <span :class="cap">Focus sulle schede in alto</span>
      </div>
      <div :class="ex">
        <div :class="tvFrame" :style="wide">
          <ButtonBar label="Tasti">
            <ButtonHint><Kbd :shape="Face">A</Kbd><span>Scegli</span></ButtonHint>
            <ButtonHint><Kbd :shape="Face">X</Kbd><span>Ripristina</span></ButtonHint>
            <ButtonHint><Kbd :shape="Face">B</Kbd><span>Indietro</span></ButtonHint>
            <ButtonHint
              ><Kbd :shape="Dpad" :icon="MoveHorizontal" label="Croce sinistra e destra" /><span
                >Cambia</span
              ></ButtonHint
            >
            <ButtonHint
              ><KbdRow><Kbd :shape="Shoulder">L2</Kbd><Kbd :shape="Shoulder">R2</Kbd></KbdRow
              ><span>Cambia livello</span></ButtonHint
            >
          </ButtonBar>
        </div>
        <span :class="cap"
          >Impostazioni: la croce (un solo tasto) cambia il valore, L2 / R2 il livello; L / R
          restano alle sezioni</span
        >
      </div>
      <div :class="ex">
        <div :class="tvFrame" :style="wide">
          <ButtonBar label="Tasti">
            <ButtonHint><Kbd :shape="Face">A</Kbd><span>Scegli</span></ButtonHint>
            <ButtonHint><Kbd :shape="Face">B</Kbd><span>Indietro</span></ButtonHint>
            <ButtonHint
              ><KbdRow><Kbd :shape="Shoulder">L</Kbd><Kbd :shape="Shoulder">R</Kbd></KbdRow
              ><span>Cambia sezione</span></ButtonHint
            >
          </ButtonBar>
        </div>
        <span :class="cap">Scheda del gioco</span>
      </div>
    </div>
  </section>
  <section v-if="kit.density === KitDensity.Desktop" :class="block">
    <h3 :class="head">Scrivania · nel piede del menu rapido</h3>
    <div class="flex flex-wrap items-start gap-x-8 gap-y-6">
      <div :class="ex">
        <div :class="foot" :style="{ width: '560px' }">
          <Button :icon="Power">Chiudi il gioco</Button>
          <span class="flex-1" />
          <Button :emphasis="ButtonEmphasis.High" :icon="Play"
            >Riprendi il gioco <Kbd :tone="KbdTone.OnAccent">Esc</Kbd></Button
          >
        </div>
        <span :class="cap"
          >Al primo livello, con la tastiera: Esc è già dentro «Riprendi il gioco», la barra non ha
          suggerimenti</span
        >
      </div>
      <div :class="ex">
        <div :class="foot" :style="{ width: '560px' }">
          <Button :icon="Power">Chiudi il gioco</Button>
          <span class="flex-1" />
          <ButtonBar label="Tasti" :form="ButtonBarForm.Row">
            <ButtonHint><Kbd :shape="Face">B</Kbd><span>Indietro</span></ButtonHint>
          </ButtonBar>
          <Button :emphasis="ButtonEmphasis.High" :icon="Play">Riprendi il gioco</Button>
        </div>
        <span :class="cap"
          >Con un controller, in una pagina del menu rapido: B torna indietro, quindi esce da
          «Riprendi il gioco» e va nella barra</span
        >
      </div>
    </div>
  </section>
  <section v-if="kit.density === KitDensity.Touch" :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="ex">
      <div>
        <ButtonBar label="Tasti" :form="ButtonBarForm.Row">
          <ButtonHint><Kbd :shape="Face">B</Kbd><span>Indietro</span></ButtonHint>
        </ButtonBar>
      </div>
      <span :class="cap"
        >Solo con un controller collegato al telefono, come sulla Scrivania; al tocco non c’è</span
      >
    </div>
  </section>
  <section v-if="tv()" :class="block">
    <h3 :class="head">TV · le altre forme (README, bundle.css)</h3>
    <div class="flex flex-wrap items-start gap-x-8 gap-y-6">
      <div :class="ex">
        <div
          class="relative overflow-hidden rounded-lg bg-surface-lowest"
          :style="{ width: '960px', height: '320px' }"
        >
          <ButtonBar label="Tasti" :form="ButtonBarForm.Overlay">
            <ButtonHint><Kbd :shape="Face">A</Kbd><span>Scegli</span></ButtonHint>
            <ButtonHint><Kbd :shape="Face">B</Kbd><span>Riprendi il gioco</span></ButtonHint>
          </ButtonBar>
        </div>
        <span :class="cap"
          >Sopra il gioco col menu rapido aperto: in fondo, dentro il margine di 60</span
        >
      </div>
      <div :class="ex">
        <div
          class="relative flex items-end overflow-hidden rounded-lg"
          :style="{ width: '960px', height: '320px' }"
        >
          <div class="absolute inset-0 bg-scrim" />
          <ButtonBar label="Tasti" class="w-full" on-scrim>
            <ButtonHint><Kbd :shape="Face">A</Kbd><span>Apri</span></ButtonHint>
            <ButtonHint><Kbd :shape="Face">B</Kbd><span>Chiudi</span></ButtonHint>
          </ButtonBar>
        </div>
        <span :class="cap">Sopra il velo (ricerca ovunque, Dialog in TV): le parole in ink</span>
      </div>
      <div :class="ex">
        <div class="rounded-lg bg-surface p-6">
          <ButtonBar label="Tasti" :form="ButtonBarForm.Stack">
            <ButtonHint><Kbd :shape="Face">A</Kbd><span>Scegli</span></ButtonHint>
            <ButtonHint><Kbd :shape="Face">X</Kbd><span>Rimuovi la copertina</span></ButtonHint>
            <ButtonHint><Kbd :shape="Face">B</Kbd><span>Indietro</span></ButtonHint>
          </ButtonBar>
        </div>
        <span :class="cap">In colonna, nel Dialog della copertina</span>
      </div>
    </div>
  </section>
  <section v-if="tv()" :class="block">
    <h3 :class="head">TV · i glifi del controller collegato (lib/padGlyphs.ts)</h3>
    <div class="flex flex-col gap-4">
      <div v-for="r in rows" :key="r.family" :class="ex">
        <div :class="tvFrame" :style="wide">
          <ButtonBar label="Tasti">
            <ButtonHint v-for="h in r.hints" :key="h.action">
              <Kbd :shape="Face" :icon="h.key.icon" :label="h.key.label">{{ h.key.text }}</Kbd>
              <span>{{ h.label }}</span>
            </ButtonHint>
          </ButtonBar>
        </div>
        <span :class="cap">{{ r.family }}</span>
      </div>
    </div>
  </section>
</template>
