<script setup lang="ts">
// Kit «Kbd» (project/components/Kbd/preview.html), with the shapes TvGlyph drew (face, shoulder,
// d-pad, PlayStation's shapes as icons); which glyph a controller prints stays lib/padGlyphs.ts's.
import { ArrowDown, ArrowUp, ChevronLeft, CornerDownLeft, MoveHorizontal, Play } from '@lucide/vue'
import { Circle, Square, Triangle, X } from '@lucide/vue'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { Kbd, KbdRow, KbdShape, KbdTone } from '@/design-system/components/kbd'

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const line = 'flex flex-wrap items-center gap-3'
const cap = 'mt-1 font-mono text-caption text-ink-faint'
const { Face, Shoulder, Dpad } = KbdShape
const hint = 'flex items-center gap-2.5 text-caption-tv font-medium'
</script>

<template>
  <section :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <div :class="line">
          <Kbd>Esc</Kbd>
          <KbdRow><Kbd>Ctrl</Kbd><Kbd>K</Kbd></KbdRow>
          <Kbd :icon="ArrowUp" label="Su" />
          <Kbd :icon="ArrowDown" label="Giù" />
          <Kbd :icon="CornerDownLeft" label="Invio" />
        </div>
        <span :class="cap">Tasti della tastiera</span>
      </div>
      <div :class="ex">
        <div :class="line">
          <Kbd :shape="Face">A</Kbd><Kbd :shape="Face">B</Kbd><Kbd :shape="Face">X</Kbd
          ><Kbd :shape="Face">Y</Kbd><Kbd :shape="Shoulder">L</Kbd><Kbd :shape="Shoulder">R</Kbd>
        </div>
        <span :class="cap">Tasti del controller: frontali tondi, dorsali a pillola</span>
      </div>
      <div :class="ex">
        <div :class="line">
          <Kbd :shape="Dpad" :icon="MoveHorizontal" label="Croce sinistra e destra" />
          <Kbd :shape="Dpad" :icon="ChevronLeft" label="Croce sinistra" />
          <Kbd :shape="Face" :icon="X" label="Croce" />
          <Kbd :shape="Face" :icon="Circle" label="Cerchio" />
          <Kbd :shape="Face" :icon="Square" label="Quadrato" />
          <Kbd :shape="Face" :icon="Triangle" label="Triangolo" />
        </div>
        <span :class="cap">Croce e forme PlayStation (prima TvGlyph)</span>
      </div>
      <div :class="ex">
        <p class="m-0 text-body text-ink-muted">
          Premi <Kbd>Esc</Kbd> o <Kbd>Home</Kbd> per il menu rapido
        </p>
        <span :class="cap">In una riga di testo</span>
      </div>
      <div :class="ex">
        <Button :emphasis="ButtonEmphasis.High" :icon="Play"
          >Riprendi <Kbd :tone="KbdTone.OnAccent">Esc</Kbd></Button
        >
        <span :class="cap">Dentro la High</span>
      </div>
    </div>
  </section>
  <section :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="row" data-density="touch">
      <div :class="ex">
        <div :class="line">
          <Kbd :shape="Face">A</Kbd><Kbd :shape="Face">B</Kbd><Kbd :shape="Shoulder">L</Kbd
          ><Kbd :shape="Shoulder">Start</Kbd>
        </div>
        <span :class="cap">Altezza 24</span>
      </div>
    </div>
  </section>
  <section :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="row" data-layout="tv">
      <div :class="ex">
        <div :class="[line, 'gap-6']">
          <span :class="hint"><Kbd :shape="Face">A</Kbd> Gioca</span>
          <span :class="hint"><Kbd :shape="Face">B</Kbd> Indietro</span>
          <span :class="hint"
            ><KbdRow><Kbd :shape="Shoulder">L</Kbd><Kbd :shape="Shoulder">R</Kbd></KbdRow> Cambia
            sezione</span
          >
        </div>
        <span :class="cap">La barra dei tasti in basso</span>
      </div>
      <div :class="ex">
        <div :class="line">
          <Kbd :shape="Dpad" :icon="MoveHorizontal" label="Croce sinistra e destra" />
          <Kbd>Esc</Kbd>
        </div>
        <span :class="cap">La croce resta a raggio 4, il tasto passa a 8</span>
      </div>
    </div>
  </section>
</template>
