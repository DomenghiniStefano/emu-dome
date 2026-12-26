<script setup lang="ts">
// One control of the touch layout, placed where the layout puts it: its centre at the layout's
// fractions of the area, scaled by its size, faded by `touch.topac` times its own opacity (the
// key's own rest / held opacity is the design system's, Kit «TouchControls»). Each control is a
// pad of its own (`TouchPad`, the style of `touch.tskin`), so it draws the same in the game and in
// the C06 editor. The part keeps the Kit's size (`--pk-*`), so the screens measure its box from
// the element (`data-touch-control`, `offsetWidth` ignores the scale).
// Playing (`interactive`): a button reports its presses, the d-pad its directions, a stick its
// place, the menu opens the quick menu (its key shows `speed` while the game is not at 1×). In
// the C06 editor it only draws, the chosen one ringed (a key's own focus ring, the cross's and a
// stick's around their box); the editor takes the pointer on the wrapper.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import type { Button as GameButton, TouchControl, TouchStickId } from '@/emu'
import { PadKey, PadKeyKind, TouchPad } from '@/design-system/components/touch-controls'
import TouchDpad from './TouchDpad.vue'
import TouchStick from './TouchStick.vue'
import { PAD_STYLE, type TouchSkin } from './skins'
import { gameButton, stickMark, stickOf } from './touchControls'

const props = defineProps<{
  control: TouchControl
  skin: TouchSkin
  /** `touch.topac`, per cent. */
  opacity: number
  interactive: boolean
  /** A «hold» button held down. */
  latched?: boolean
  /** The C06 editor's chosen control. */
  selected?: boolean
  /** The speed the menu key shows in place of its glyph («4×»); none at 1×. */
  speed?: string
}>()
const emit = defineEmits<{
  down: [GameButton]
  up: [GameButton]
  dirs: [GameButton[]]
  stick: [TouchStickId, number, number]
  menu: []
}>()
const { t } = useI18n()

const button = computed(() => gameButton(props.control.id))
/** Each button's key. */
const KIND: Partial<Record<TouchControl['id'], PadKeyKind>> = {
  l: PadKeyKind.Shoulder,
  r: PadKeyKind.Shoulder,
  // shortcut: ZL / ZR take the shoulders' look until their own is designed with the owner.
  zl: PadKeyKind.Shoulder,
  zr: PadKeyKind.Shoulder,
  a: PadKeyKind.Face,
  b: PadKeyKind.Face,
  x: PadKeyKind.Face,
  y: PadKeyKind.Face,
  start: PadKeyKind.System,
  select: PadKeyKind.System,
}
const kind = computed(() => KIND[props.control.id])
/** The stick the control is (both rings alike, the C-stick told by its letter). */
const stick = computed(() => stickOf(props.control.id))
const letter = computed(() => stickMark(props.control.id))
/** The editor's ring around a part that is not a key (the cross, a stick). */
const ringed = computed(
  () => !!props.selected && (props.control.id === 'dpad' || stick.value !== null),
)

// Values worked out from the layout at run time: only a style can carry them.
const place = computed(() => ({
  left: `${props.control.x * 100}%`,
  top: `${props.control.y * 100}%`,
  transform: `translate(-50%, -50%) scale(${props.control.size / 100})`,
}))
const fade = computed(() => ({ opacity: (props.opacity * props.control.opacity) / 10_000 }))
const mark = computed(() => ({ 'data-touch-control': props.control.id }))

function press(e: PointerEvent, b: GameButton) {
  if (!props.interactive) return
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  emit('down', b)
}
function release(b: GameButton) {
  if (props.interactive) emit('up', b)
}
</script>

<template>
  <div
    v-bind="mark"
    class="absolute"
    :class="[
      interactive ? 'pointer-events-none' : 'pointer-events-auto cursor-grab touch-none',
      ringed ? 'outline-ring outline-offset-ring outline-focus-ring outline-solid' : '',
    ]"
    :style="place"
  >
    <!-- Playing, only the part itself takes a touch (a round key's corners let it through to the
         game); in the editor the wrapper takes it. The user's fade over the key's own. -->
    <TouchPad
      :pad-style="PAD_STYLE[skin]"
      :style="fade"
      :class="interactive ? '*:pointer-events-auto' : '*:pointer-events-none'"
    >
      <TouchDpad
        v-if="control.id === 'dpad'"
        :interactive="interactive"
        @dirs="d => emit('dirs', d)"
      />
      <TouchStick
        v-else-if="stick"
        :interactive="interactive"
        :mark="letter ? t(letter) : undefined"
        @move="(x, y) => emit('stick', stick!, x, y)"
      />
      <PadKey
        v-else-if="control.id === 'menu'"
        :kind="PadKeyKind.Menu"
        :chosen="selected"
        :tabindex="interactive ? undefined : -1"
        @click="interactive && emit('menu')"
      >
        <template v-if="speed" #default>{{ speed }}</template>
      </PadKey>
      <PadKey
        v-else-if="button && kind"
        :kind="kind"
        :held="latched"
        :chosen="selected"
        @pointerdown="(e: PointerEvent) => press(e, button!)"
        @pointerup="release(button!)"
        @pointercancel="release(button!)"
      >
        {{ t(`touch.${control.id}`) }}
      </PadKey>
    </TouchPad>
  </div>
</template>
