<script setup lang="ts">
// The button of the connected controller that carries out `action`, drawn as a Kbd (Kit «Kbd»,
// «ButtonBar»): the position comes from the routing and `pad.confirm`, its words from the
// controller's family (lib/padGlyphs.ts): a letter or a name, PlayStation's shapes and the d-pad's
// arrows as icons named for a screen reader. Its shape is the object's: a face button a circle,
// a shoulder or Start a pill, the d-pad a square.
import { computed } from 'vue'
import { backendKey, useI18n } from '@/i18n/typed'
import { Kbd, KbdShape, KbdTone } from '@/design-system/components/kbd'
import { uiMode } from '@/composables/useUiMode'
import { actionPos, PAD_SHAPE_ICONS, padGlyph, type PadAction } from '@/lib/padGlyphs'

const props = withDefaults(
  defineProps<{
    action: PadAction
    /** Inside a High button (the hero's «Gioca»). */
    tone?: KbdTone
  }>(),
  { tone: KbdTone.Default },
)

const { t } = useI18n()

const pos = computed(() => actionPos(props.action, uiMode.confirm))
const glyph = computed(() => padGlyph(uiMode.pad?.family ?? null, pos.value))
const dpad = computed(() => ['left', 'right', 'down'].includes(pos.value))
const shape = computed(() =>
  dpad.value
    ? KbdShape.Dpad
    : ['l1', 'r1', 'l2', 'r2', 'start'].includes(pos.value)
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
    :icon="PAD_SHAPE_ICONS[glyph.shape]"
    :label="t(shapeName)"
  />
  <Kbd v-else :shape="shape" :tone="tone">{{ t(glyph.key) }}</Kbd>
</template>
