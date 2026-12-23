<script setup lang="ts">
// Kit «TouchControls» (project/components/TouchControls/preview.html): every part in «Fumé» and
// «Contorno», at rest and held, then on the phone: Game Boy Advance on its side (A and B on a
// diagonal), Nintendo 3DS upright (the Circle Pad above the cross), and the Nintendo DS's four
// faces in their rhombus. Phone only, so shown at the touch density; the game is a cover's colours.
import {
  PadDpad,
  PadFaces,
  PadKey,
  PadKeyKind,
  PadStick,
  PadStyle,
  TouchPad,
} from '@/design-system/components/touch-controls'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()
const is = (density: KitDensity) => kit.density === density

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-lg font-mono text-caption text-ink-faint'
const strip = 'flex flex-wrap items-center gap-6 rounded-lg px-7 py-6'
const screen = 'relative overflow-hidden bg-letterbox'
const at = 'absolute'
const game = 'absolute'
const { Face, Shoulder, System, Menu } = PadKeyKind
const STYLES = [
  { style: PadStyle.Smoke, name: '«Fumé»: riempimento pad-smoke a 0,6, bordo pad-smoke-edge' },
  {
    style: PadStyle.Outline,
    name: '«Contorno»: niente riempimento, bordo chiaro pad-outline-edge',
  },
]

// The game behind the pad, as the Kit draws it: a cover's colours.
const cover = {
  background: 'linear-gradient(135deg, var(--cover-1), var(--cover-3) 55%, var(--cover-2))',
}
const frame = (width: number, height: number) => ({
  width: `${width}px`,
  height: `${height}px`,
  borderRadius: '28px',
})
</script>

<template>
  <section v-if="is(KitDensity.Touch)" :class="block">
    <h3 :class="head">Le parti · «Fumé» e «Contorno»</h3>
    <div v-for="held in [false, true]" :key="String(held)" :class="row">
      <div v-for="s in STYLES" :key="s.style" :class="ex">
        <TouchPad :pad-style="s.style" :class="strip" :style="cover">
          <PadKey :kind="Shoulder" :held="held">L</PadKey>
          <PadKey :kind="Menu" />
          <PadKey :kind="Shoulder">R</PadKey>
          <PadDpad :held="held ? ['right'] : []" />
          <PadStick :held="held" :knob="held ? { x: 14, y: -10 } : undefined" />
          <PadFaces>
            <PadKey :kind="Face" data-key="X">X</PadKey>
            <PadKey :kind="Face" data-key="Y">Y</PadKey>
            <PadKey :kind="Face" data-key="A" :held="held">A</PadKey>
            <PadKey :kind="Face" data-key="B">B</PadKey>
          </PadFaces>
          <PadKey :kind="System">Select</PadKey>
          <PadKey :kind="System">Start</PadKey>
        </TouchPad>
        <span :class="cap">{{
          held ? 'Premuti (L, croce destra, Circle Pad, A): opacità 0,9, esce in avanti' : s.name
        }}</span>
      </div>
    </div>
    <h3 :class="head">Sul telefono</h3>
    <div :class="row">
      <div :class="ex">
        <TouchPad :pad-style="PadStyle.Smoke" :class="screen" :style="frame(800, 370)">
          <div
            :class="game"
            :style="{ ...cover, left: '122px', top: '0', width: '556px', height: '370px' }"
          />
          <div :class="at" :style="{ left: '24px', top: '20px' }">
            <PadKey :kind="Shoulder">L</PadKey>
          </div>
          <div :class="at" :style="{ left: '382px', top: '20px' }">
            <PadKey :kind="Menu" />
          </div>
          <div :class="at" :style="{ right: '24px', top: '20px' }">
            <PadKey :kind="Shoulder">R</PadKey>
          </div>
          <div :class="at" :style="{ left: '40px', top: '200px' }">
            <PadDpad :held="['right']" />
          </div>
          <div :class="at" :style="{ right: '32px', top: '206px' }">
            <PadFaces two>
              <PadKey :kind="Face" data-key="A" held>A</PadKey>
              <PadKey :kind="Face" data-key="B">B</PadKey>
            </PadFaces>
          </div>
          <div class="absolute flex gap-7" :style="{ left: '326px', bottom: '14px' }">
            <PadKey :kind="System">Select</PadKey>
            <PadKey :kind="System">Start</PadKey>
          </div>
        </TouchPad>
        <span :class="cap"
          >Orizzontale, Game Boy Advance, «Fumé»: solo A e B, in diagonale. Premuti: croce destra e
          A</span
        >
      </div>
      <div :class="ex">
        <TouchPad :pad-style="PadStyle.Outline" :class="screen" :style="frame(360, 800)">
          <div
            :class="game"
            :style="{ ...cover, left: '0', top: '24px', width: '360px', height: '216px' }"
          />
          <div
            :class="game"
            :style="{
              ...cover,
              left: '36px',
              top: '248px',
              width: '288px',
              height: '216px',
              filter: 'hue-rotate(40deg)',
            }"
          />
          <div :class="at" :style="{ left: '20px', top: '488px' }">
            <PadKey :kind="Shoulder" held>L</PadKey>
          </div>
          <div :class="at" :style="{ left: '162px', top: '488px' }">
            <PadKey :kind="Menu" />
          </div>
          <div :class="at" :style="{ right: '20px', top: '488px' }">
            <PadKey :kind="Shoulder">R</PadKey>
          </div>
          <div :class="at" :style="{ left: '20px', top: '528px' }">
            <PadStick held :knob="{ x: 14, y: -10 }" />
          </div>
          <div :class="at" :style="{ left: '20px', top: '652px' }">
            <PadDpad />
          </div>
          <div :class="at" :style="{ right: '18px', top: '540px' }">
            <PadFaces>
              <PadKey :kind="Face" data-key="X">X</PadKey>
              <PadKey :kind="Face" data-key="Y">Y</PadKey>
              <PadKey :kind="Face" data-key="A">A</PadKey>
              <PadKey :kind="Face" data-key="B">B</PadKey>
            </PadFaces>
          </div>
          <div class="absolute flex gap-6" :style="{ left: '194px', bottom: '40px' }">
            <PadKey :kind="System">Select</PadKey>
            <PadKey :kind="System">Start</PadKey>
          </div>
        </TouchPad>
        <span :class="cap"
          >Verticale, Nintendo 3DS, «Contorno»: il Circle Pad sopra la croce, Select e Start sotto i
          frontali. Premuti: L e Circle Pad</span
        >
      </div>
      <div :class="ex">
        <TouchPad :pad-style="PadStyle.Smoke" :class="strip" :style="cover">
          <PadFaces>
            <PadKey :kind="Face" data-key="X" held>X</PadKey>
            <PadKey :kind="Face" data-key="Y">Y</PadKey>
            <PadKey :kind="Face" data-key="A">A</PadKey>
            <PadKey :kind="Face" data-key="B">B</PadKey>
          </PadFaces>
          <PadKey :kind="Face" chosen>A</PadKey>
        </TouchPad>
        <span :class="cap"
          >Nintendo DS: A B X Y a rombo (X premuto). A destra, il tasto scelto nell’editor della
          disposizione, con l’anello</span
        >
      </div>
    </div>
  </section>
</template>
