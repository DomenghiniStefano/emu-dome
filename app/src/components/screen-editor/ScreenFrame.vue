<script setup lang="ts">
// One screen in the C09 editor: a frame where the game draws that screen (or, with no game open,
// a placeholder with its name). Drag it to move it; the selected one is ringed in the accent and
// has the round handle outside its bottom-right corner that resizes it (ResizeHandle). Focused (L1 / R1, a click, Tab), the d-pad and the arrows
// move it (the editor's own steps, useScreenEditor).
import { computed } from 'vue'
import type { CustomScreen } from '@/emu'
import ResizeHandle from './ResizeHandle.vue'
import { handleAt } from './resizeHandle'
import { SCREEN_ATTR } from './screenEditor'

const props = defineProps<{
  screen: CustomScreen
  /** The name it shows («Superiore», «Touch»): the picture it holds, swapped or not. */
  label: string
  selected: boolean
  /** No game open: drawn as a placeholder with its name. */
  placeholder: boolean
  /** The window the frame's fractions are of, CSS px (where the handle has room). */
  area: { width: number; height: number }
  /** The open options panel's rectangle in the window (CSS px), which the handle keeps clear of. */
  panel?: { x: number; y: number; w: number; h: number } | null
}>()
const emit = defineEmits<{
  /** A press on the frame (`corner`: on its resize corner). */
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
 * of the window). */
const handle = computed(() => {
  const { x, y, w, h } = props.screen
  const { width, height } = props.area
  const rect = { x: x * width, y: y * height, w: w * width, h: h * height }
  const at = handleAt(rect, { w: width, h: height }, undefined, props.panel ?? null)
  return { x: at.x - rect.x, y: at.y - rect.y }
})
</script>

<template>
  <div
    v-bind="mark"
    tabindex="0"
    :aria-label="label"
    :aria-current="selected ? 'true' : undefined"
    class="absolute cursor-grab touch-none legacy-focus-ring-none select-none"
    :class="
      selected
        ? 'outline-solid outline-legacy-ring outline-offset-legacy-ring outline-legacy-accent'
        : 'outline outline-legacy-line-strong'
    "
    :style="box"
    @pointerdown="e => emit('press', e, false)"
    @focus="emit('focus')"
  >
    <span
      v-if="placeholder"
      class="flex size-full items-center justify-center bg-legacy-surface-raised font-legacy-semibold text-legacy-ink-muted"
    >
      {{ label }}
    </span>
    <!-- At the bottom: the editors' captions and panels stand at the top of the window (#140). -->
    <span
      v-else
      class="absolute bottom-legacy-6 left-legacy-8 rounded-legacy-badge border border-legacy-line bg-legacy-glass-thick px-legacy-6 text-legacy-caption font-legacy-semibold"
    >
      {{ label }}
    </span>
    <ResizeHandle
      v-if="selected"
      :x="handle.x"
      :y="handle.y"
      @press="e => emit('press', e, true)"
    />
  </div>
</template>
