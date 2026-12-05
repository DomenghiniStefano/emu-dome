<script setup lang="ts">
// The input display (#242): the buttons and sticks the core reads, drawn over the game for whoever
// streams, in the touch controls' «Fumé» colours: a button outlined on the dark glass, filled with
// the text colour while it is held. One drawing per console (inputDisplayLayout.ts), scaled to the
// box. It is moved by its title bar and resized by its corner like the key table, with the same box
// (key-table/useKeyTableBox.ts), and keeps its console's shape. It never takes the focus nor a press
// meant for the game: its button is out of the tab order, a press on it stops here, and the game
// goes on.
import { computed, useId } from 'vue'
import { GripHorizontal, MoveDiagonal2, X } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import type { ConsoleId, InputDisplayState } from '@/emu'
import type { KeyTablePlacement } from '@/generated/KeyTablePlacement'
import { Button, ButtonSize, ButtonVariant } from '@/design-system/components/button'
import { useKeyTableBox } from '@/components/key-table/useKeyTableBox'
import {
  DPAD_ARMS,
  DPAD_BOX,
  DPAD_CROSS,
  DPAD_EDGE,
  SHOULDER,
  SHOULDER_BOX,
} from '@/components/touch/padGeometry'
import { firstPlacement, limitsFor } from './inputDisplayBox'
import {
  FACE_RADIUS,
  KNOB_RADIUS,
  PILL,
  SHOULDER_SCALE,
  STICK_RADIUS,
  knobOffset,
  layoutFor,
  stickMoved,
} from './inputDisplayLayout'

const props = defineProps<{
  console: ConsoleId
  state: InputDisplayState
  /** Where it was left; null the first time. */
  placement: KeyTablePlacement | null
}>()
const emit = defineEmits<{ place: [placement: KeyTablePlacement]; hide: [] }>()
const { t } = useI18n()

const layout = computed(() => layoutFor(props.console))
const box = useKeyTableBox(
  () => props.placement,
  p => emit('place', p),
  { limits: () => limitsFor(props.console), first: firstPlacement },
)
const held = computed(() => new Set<string>(props.state.buttons))
const isHeld = (button: string) => held.value.has(button)

/** The colours of a shape and of its letter, held or not (the touch controls' «Fumé», tokens). */
const SHAPE = {
  rest: 'fill-pad-smoke stroke-pad-smoke-edge',
  held: 'fill-pad-ink stroke-pad-ink',
}
const LETTER = { rest: 'fill-pad-ink', held: 'fill-pad-smoke' }
const KNOB = {
  rest: 'fill-pad-smoke-held stroke-pad-smoke-edge',
  held: 'fill-pad-ink stroke-pad-ink',
}
const look = (on: boolean) => (on ? 'held' : 'rest')

const EDGE = 1.5
const LETTER_SIZE = { face: 13, shoulder: 10.5, pill: 8 }
/** The d-pad's cross is drawn in its own 116-unit box: scaled to its size here. */
const dpadScale = (size: number) => size / DPAD_BOX
/** The cross as a clip for the lit arms. */
const clipId = `dpad-${useId()}`
const shoulderMove = (x: number, y: number) =>
  `translate(${x - (SHOULDER_BOX.width / 2) * SHOULDER_SCALE} ${y - (SHOULDER_BOX.height / 2) * SHOULDER_SCALE}) scale(${SHOULDER_SCALE})`
const stickState = (which: 'left' | 'right') => props.state[which]
</script>

<template>
  <section
    data-input-display
    :aria-label="t('inputDisplay.title')"
    class="glass-thick fixed z-overlay flex flex-col overflow-hidden"
    :style="box.style.value"
    @pointerdown.stop
    @mousedown.prevent
  >
    <header
      class="flex h-titlebar flex-none cursor-grab touch-none items-center gap-6 pr-4 pl-8 select-none active:cursor-grabbing"
      @pointerdown="e => box.press('move', e)"
      @pointermove.stop="box.move"
      @pointerup.stop="box.end"
      @pointercancel.stop="box.end"
    >
      <GripHorizontal
        class="flex-none text-ink-muted"
        :size="16"
        :stroke-width="1.75"
        aria-hidden="true"
      />
      <h2 class="m-0 min-w-0 flex-1 truncate text-label">{{ t('inputDisplay.title') }}</h2>
      <Button
        :variant="ButtonVariant.Ghost"
        :size="ButtonSize.IconSmall"
        :icon="X"
        :label="t('inputDisplay.hide')"
        tabindex="-1"
        @click="emit('hide')"
      />
    </header>

    <svg
      class="block min-h-0 w-full flex-1"
      :viewBox="`0 0 ${layout.width} ${layout.height}`"
      role="img"
      :aria-label="t('inputDisplay.label')"
    >
      <template v-for="(part, i) in layout.parts" :key="i">
        <g v-if="part.kind === 'face'" :data-button="part.button" :data-held="isHeld(part.button)">
          <circle
            :cx="part.x"
            :cy="part.y"
            :r="FACE_RADIUS - EDGE / 2"
            :stroke-width="EDGE"
            :class="SHAPE[look(isHeld(part.button))]"
          />
          <text
            :x="part.x"
            :y="part.y"
            text-anchor="middle"
            dominant-baseline="central"
            :font-size="LETTER_SIZE.face"
            class="font-semibold select-none"
            :class="LETTER[look(isHeld(part.button))]"
          >
            {{ t(part.label) }}
          </text>
        </g>

        <g
          v-else-if="part.kind === 'shoulder'"
          :data-button="part.button"
          :data-held="isHeld(part.button)"
        >
          <path
            :d="SHOULDER"
            :transform="`${shoulderMove(part.x, part.y)}${part.side === 'right' ? ` matrix(-1 0 0 1 ${SHOULDER_BOX.width} 0)` : ''}`"
            :stroke-width="EDGE / SHOULDER_SCALE"
            stroke-linejoin="round"
            :class="SHAPE[look(isHeld(part.button))]"
          />
          <text
            :x="part.x"
            :y="part.y"
            text-anchor="middle"
            dominant-baseline="central"
            :font-size="LETTER_SIZE.shoulder"
            class="font-semibold select-none"
            :class="LETTER[look(isHeld(part.button))]"
          >
            {{ t(part.label) }}
          </text>
        </g>

        <g
          v-else-if="part.kind === 'pill'"
          :data-button="part.button"
          :data-held="isHeld(part.button)"
        >
          <rect
            :x="part.x - PILL.width / 2 + EDGE / 2"
            :y="part.y - PILL.height / 2 + EDGE / 2"
            :width="PILL.width - EDGE"
            :height="PILL.height - EDGE"
            :rx="(PILL.height - EDGE) / 2"
            :stroke-width="EDGE"
            :class="SHAPE[look(isHeld(part.button))]"
          />
          <text
            :x="part.x"
            :y="part.y"
            text-anchor="middle"
            dominant-baseline="central"
            :font-size="LETTER_SIZE.pill"
            class="font-semibold select-none"
            :class="LETTER[look(isHeld(part.button))]"
          >
            {{ t(part.label) }}
          </text>
        </g>

        <g
          v-else-if="part.kind === 'dpad'"
          data-dpad
          :transform="`translate(${part.x - part.size / 2} ${part.y - part.size / 2}) scale(${dpadScale(part.size)})`"
        >
          <defs>
            <clipPath :id="clipId"><path :d="DPAD_CROSS" /></clipPath>
          </defs>
          <path :d="DPAD_CROSS" class="fill-pad-smoke" stroke="none" />
          <g :clip-path="`url(#${clipId})`" stroke="none">
            <template v-for="arm in DPAD_ARMS" :key="arm.dir">
              <rect
                v-if="isHeld(arm.dir)"
                v-bind="arm.rect"
                :data-button="arm.dir"
                class="fill-pad-ink"
              />
            </template>
          </g>
          <path
            :d="DPAD_CROSS"
            fill="none"
            :stroke-width="DPAD_EDGE / dpadScale(part.size)"
            stroke-linejoin="round"
            class="stroke-pad-smoke-edge"
          />
          <g stroke="none">
            <polygon
              v-for="arm in DPAD_ARMS"
              :key="arm.dir"
              :points="arm.arrow"
              :class="isHeld(arm.dir) ? 'fill-pad-smoke' : 'fill-pad-ink'"
            />
          </g>
        </g>

        <g v-else :data-stick="part.stick" :data-moved="stickMoved(stickState(part.stick))">
          <circle
            :cx="part.x"
            :cy="part.y"
            :r="STICK_RADIUS - EDGE / 2"
            :stroke-width="EDGE"
            class="fill-pad-smoke stroke-pad-smoke-edge"
          />
          <circle
            :cx="part.x + knobOffset(stickState(part.stick))[0]"
            :cy="part.y + knobOffset(stickState(part.stick))[1]"
            :r="KNOB_RADIUS - EDGE / 2"
            :stroke-width="EDGE"
            :class="KNOB[look(stickMoved(stickState(part.stick)))]"
          />
        </g>
      </template>
    </svg>

    <!-- The corner: where a press resizes. -->
    <span
      class="absolute right-0 bottom-0 flex size-20 cursor-nwse-resize touch-none items-center justify-center"
      aria-hidden="true"
      @pointerdown="e => box.press('size', e)"
      @pointermove.stop="box.move"
      @pointerup.stop="box.end"
      @pointercancel.stop="box.end"
    >
      <MoveDiagonal2 class="text-ink-muted" :size="14" :stroke-width="1.75" />
    </span>
  </section>
</template>
