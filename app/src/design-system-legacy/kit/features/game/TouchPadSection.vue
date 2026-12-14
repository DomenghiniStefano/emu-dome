<script setup lang="ts">
// The touch controls' two styles (`touch.tskin`, owner 2026-11-22) as the game shows them: every
// control of a 3DS (the most there are) through TouchControl, over a game's colours, at the
// style's fade. Playable here: press the d-pad between two arms, drag the Circle Pad, hold a
// button (each lights while held). Each control sits in a box of its own size.
import type { TouchControl as Control, TouchControlId } from '@/emu'
import TouchControl from '@/components/touch/TouchControl.vue'
import { TOUCH_SKINS } from '@/components/touch/skins'
import GameStage from '@/design-system-legacy/kit/features/game/GameStage.vue'
import KitSection from '@/design-system-legacy/kit/KitSection.vue'
import KitState from '@/design-system-legacy/kit/KitState.vue'
import { KitGroup } from '@/design-system-legacy/kit/review'

/** Each control and the box it is drawn in (its own size at 100 %). */
const CONTROLS: [TouchControlId, string][] = [
  ['l', 'h-legacy-pad-strip w-legacy-pad-shoulder'],
  ['menu', 'size-legacy-pad-strip'],
  ['r', 'h-legacy-pad-strip w-legacy-pad-shoulder'],
  ['dpad', 'size-legacy-dpad'],
  ['circlePad', 'size-legacy-pad-stick'],
  ['y', 'size-legacy-pad-face'],
  ['x', 'size-legacy-pad-face'],
  ['b', 'size-legacy-pad-face'],
  ['a', 'size-legacy-pad-face'],
  ['select', 'h-legacy-pad-system-h w-legacy-pad-system'],
  ['start', 'h-legacy-pad-system-h w-legacy-pad-system'],
  ['zl', 'h-legacy-pad-strip w-legacy-pad-shoulder'],
  ['zr', 'h-legacy-pad-strip w-legacy-pad-shoulder'],
  ['cStick', 'size-legacy-pad-stick'],
]
const control = (id: TouchControlId): Control => ({
  id,
  x: 0.5,
  y: 0.5,
  size: 100,
  opacity: 100,
  behaviour: 'tap',
})
</script>

<template>
  <KitSection title="Touch controls: «Fumé» and «Contorno»" :group="KitGroup.Game">
    <KitState
      v-for="skin in TOUCH_SKINS"
      :key="skin"
      :label="`${skin}: L, menu, R, d-pad, Circle Pad, Y X B A, Select, Start, ZL, ZR, C-stick (press them)`"
    >
      <GameStage :scrim="false">
        <div class="flex flex-wrap items-center gap-legacy-12">
          <div v-for="[id, box] in CONTROLS" :key="id" class="relative" :class="box">
            <TouchControl :control="control(id)" :skin="skin" :opacity="100" interactive />
          </div>
        </div>
      </GameStage>
    </KitState>
  </KitSection>
</template>
