<script setup lang="ts">
// The button of the connected controller that carries out `action`, drawn as a Kbd (Kit «Kbd»,
// «ButtonBar»): the position comes from the routing and `pad.confirm`, its words from the
// controller's family (lib/padGlyphs.ts): a letter or a name, PlayStation's shapes and the d-pad's
// arrows as icons named for a screen reader. Its shape is the object's: a face button a circle,
// a shoulder a pill, the d-pad a square.
import { computed, type Component } from 'vue'
import { backendKey, useI18n } from '@/i18n/typed'
import { ChevronLeft, ChevronRight, Circle, Square, Triangle, X } from '@lucide/vue'
import { Kbd, KbdShape, KbdTone } from '@/design-system/components/kbd'
import { uiMode } from '@/composables/useUiMode'
import { actionPos, padGlyph, type PadAction, type PadShape } from '@/lib/padGlyphs'

const props = withDefaults(
  defineProps<{
    action: PadAction
    /** Inside a High button (the hero's «Gioca»). */
    tone?: KbdTone
  }>(),
  { tone: KbdTone.Default },
)

const { t } = useI18n()

const SHAPES: Record<PadShape, Component> = {
  cross: X,
  circle: Circle,
  square: Square,
  triangle: Triangle,
  left: ChevronLeft,
  right: ChevronRight,
}

const pos = computed(() => actionPos(props.action, uiMode.confirm))
const glyph = computed(() => padGlyph(uiMode.pad?.family ?? null, pos.value))
const dpad = computed(() => pos.value === 'left' || pos.value === 'right')
const shape = computed(() =>
  dpad.value
    ? KbdShape.Dpad
    : ['l1', 'r1', 'l2', 'r2'].includes(pos.value)
      ? KbdShape.Shoulder
      : KbdShape.Face,
)
/** A glyph that is a shape is a face button or the d-pad: both have a text in that set. */
const shapeName = computed(() =>
  backendKey(`controls.pos.${dpad.value ? 'common' : 'playstation'}.${pos.value}`),
)
</script>

<template>
  <Kbd
    v-if="'shape' in glyph"
    :shape="shape"
    :tone="tone"
    :icon="SHAPES[glyph.shape]"
    :label="t(shapeName)"
  />
  <Kbd v-else :shape="shape" :tone="tone">{{ t(glyph.key) }}</Kbd>
</template>
