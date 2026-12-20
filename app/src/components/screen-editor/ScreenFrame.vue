<script setup lang="ts">
// One screen in the layout editors (C09, and C06's screens): a frame where the game draws that
// screen. Frames r07-c06-… and r07-c09-…: a `line-strong` edge (`outline`); over a game a Badge
// with its name (bottom-left in C06, top-left in C09, `badgeTop`); with no game open, on the phone
// a `surface-raised` fill (`tonal`, the same value) with the name in its middle, on a computer the edge alone over the grid
// with the Badge top-left. The chosen one wears the focus ring and the resize handle's square on
// its bottom-right corner (ResizeHandle). Drag it to move it; focused (L1 / R1, a click, Tab), the
// d-pad and the arrows move it (the editors' own steps).
import { computed } from 'vue'
import type { CustomScreen } from '@/emu'
import { Badge } from '@/design-system/components/badge'
import ResizeHandle from './ResizeHandle.vue'
import { handleAt } from './resizeHandle'
import { SCREEN_ATTR } from './screenEditor'

const props = defineProps<{
  screen: CustomScreen
  /** The name it shows («Superiore», «Schermo inferiore»): the picture it holds, swapped or not. */
  label: string
  selected: boolean
  /** No game open: drawn as a placeholder with its name. */
  placeholder: boolean
  /** The Badge at the top-left (C09) instead of the bottom-left (C06). */
  badgeTop?: boolean
  /** The window the frame's fractions are of, CSS px (where the handle has room). */
  area: { width: number; height: number }
  /** The open options panel's rectangle in the window (CSS px), which the handle keeps clear of. */
  panel?: { x: number; y: number; w: number; h: number } | null
}>()
const emit = defineEmits<{
  /** A press on the frame (`corner`: on its resize handle). */
  press: [PointerEvent, boolean]
  focus: []
}>()

const pct = (v: number) => `${v * 100}%`
const box = computed(() => ({
  left: pct(props.screen.x),
  top: pct(props.screen.y),
  width: pct(props.screen.w),
  height: pct(props.screen.h),
}))
const mark = computed(() => ({ [SCREEN_ATTR]: props.screen.id }))
/** The resize handle's place relative to the frame: outside its bottom-right corner, moved in
 * where the window has no room (a frame past the window's edge, #140: the frames are fractions
 * of the window); its square on the frame's corner, inside the window. */
const handle = computed(() => {
  const { x, y, w, h } = props.screen
  const { width, height } = props.area
  const rect = { x: x * width, y: y * height, w: w * width, h: h * height }
  const at = handleAt(rect, { w: width, h: height }, undefined, props.panel ?? null)
  const corner = {
    x: Math.min(rect.x + rect.w, width) - at.x,
    y: Math.min(rect.y + rect.h, height) - at.y,
  }
  return { x: at.x - rect.x, y: at.y - rect.y, corner }
})
</script>

<template>
  <div
    v-bind="mark"
    tabindex="0"
    :aria-label="label"
    :aria-current="selected ? 'true' : undefined"
    class="absolute box-border cursor-grab touch-none border border-solid border-outline select-none"
    :class="placeholder && 'touch:bg-tonal'"
    :style="box"
    @pointerdown="e => emit('press', e, false)"
    @focus="emit('focus')"
  >
    <!-- The chosen one's ring on a part of its own, the only ring (no `data-ring`: the focus picks
         the frame, so this is where the focus is): the frame itself has the focus, and with the
         mouse the shell drops a focused element's outline (styles.css `:root:not([data-nav])`). -->
    <span
      v-if="selected"
      class="pointer-events-none absolute inset-0 outline-ring outline-offset-ring outline-focus-ring outline-solid"
      aria-hidden="true"
    ></span>
    <template v-if="placeholder">
      <span
        class="absolute inset-0 hidden place-items-center text-(length:--d-body-fs) leading-(--d-body-lh) text-ink touch:grid"
      >
        {{ label }}
      </span>
      <Badge class="absolute top-2 left-2 touch:hidden">{{ label }}</Badge>
    </template>
    <Badge v-else class="absolute left-2" :class="badgeTop ? 'top-2' : 'bottom-2'">
      {{ label }}
    </Badge>
    <ResizeHandle
      v-if="selected"
      :x="handle.x"
      :y="handle.y"
      :corner="handle.corner"
      @press="e => emit('press', e, true)"
    />
  </div>
</template>
