<script setup lang="ts">
// A game running, composed from the new components with fake data: no interface but the HUD's
// indicators over the picture, and on the phone the touch controls around it (Game Boy Advance:
// the cross, A and B, L and R, Select and Start, the quick menu's key). The picture is a gradient
// of the game's colours. Shown at the page's density.
import { computed } from 'vue'
import { GameHud } from '@/design-system/components/game-hud'
import {
  PadDpad,
  PadFaces,
  PadKey,
  PadKeyKind,
  PadStyle,
  TouchPad,
} from '@/design-system/components/touch-controls'
import { KitDensity, upright, useKit } from '@/design-system/kit/kitState'
import { GAMES } from '@/design-system/kit/sections/gameSamples'

const kit = useKit()
const [pocket, dual, , , , starlight] = GAMES
const colours = {
  '--cover-1': pocket!.color,
  '--cover-2': dual!.color,
  '--cover-3': starlight!.color,
}
const picture = {
  ...colours,
  background: 'linear-gradient(135deg, var(--cover-1), var(--cover-3) 55%, var(--cover-2))',
}
const touch = computed(() => kit.density === KitDensity.Touch)
// The window and the game's rectangle in it, per density (the phone keeps the touch keys clear).
const box = (l: number, t: number, w: number, h: number) => ({
  left: `${l}px`,
  top: `${t}px`,
  width: `${w}px`,
  height: `${h}px`,
})
const screen = computed(() =>
  kit.density === KitDensity.Tv
    ? { frame: box(0, 0, 1392, 783), game: box(140, 0, 1112, 783) }
    : !touch.value
      ? { frame: box(0, 0, 1100, 640), game: box(124, 0, 853, 640) }
      : upright(kit)
        ? { frame: box(0, 0, 360, 740), game: box(0, 48, 360, 240) }
        : { frame: box(0, 0, 780, 360), game: box(150, 20, 480, 320) },
)
const at = (pos: Record<string, string>) => ({ position: 'absolute' as const, ...pos })
const { Face, Shoulder, System, Menu } = PadKeyKind
</script>

<template>
  <TouchPad
    :pad-style="PadStyle.Smoke"
    class="relative overflow-hidden rounded-lg bg-letterbox"
    :style="screen.frame"
  >
    <div class="absolute" :style="[picture, screen.game]">
      <GameHud speed="4×" fps="59,7 FPS" :hint="touch ? undefined : ['Esc', 'Home']" />
    </div>
    <template v-if="touch && upright(kit)">
      <div :style="at({ left: '20px', top: '320px' })"><PadKey :kind="Shoulder">L</PadKey></div>
      <div :style="at({ left: '160px', top: '320px' })"><PadKey :kind="Menu" /></div>
      <div :style="at({ right: '20px', top: '320px' })"><PadKey :kind="Shoulder">R</PadKey></div>
      <div :style="at({ left: '20px', top: '420px' })"><PadDpad /></div>
      <div :style="at({ right: '24px', top: '430px' })">
        <PadFaces two>
          <PadKey :kind="Face" data-key="A">A</PadKey>
          <PadKey :kind="Face" data-key="B">B</PadKey>
        </PadFaces>
      </div>
      <div class="absolute flex gap-6" :style="{ left: '110px', bottom: '96px' }">
        <PadKey :kind="System">Select</PadKey>
        <PadKey :kind="System">Start</PadKey>
      </div>
    </template>
    <template v-else-if="touch">
      <div :style="at({ left: '20px', top: '20px' })"><PadKey :kind="Shoulder">L</PadKey></div>
      <div :style="at({ left: '366px', top: '20px' })"><PadKey :kind="Menu" /></div>
      <div :style="at({ right: '20px', top: '20px' })"><PadKey :kind="Shoulder">R</PadKey></div>
      <div :style="at({ left: '16px', top: '196px' })"><PadDpad /></div>
      <div :style="at({ right: '16px', top: '200px' })">
        <PadFaces two>
          <PadKey :kind="Face" data-key="A">A</PadKey>
          <PadKey :kind="Face" data-key="B">B</PadKey>
        </PadFaces>
      </div>
      <div class="absolute flex gap-7" :style="{ left: '310px', bottom: '14px' }">
        <PadKey :kind="System">Select</PadKey>
        <PadKey :kind="System">Start</PadKey>
      </div>
    </template>
  </TouchPad>
</template>
