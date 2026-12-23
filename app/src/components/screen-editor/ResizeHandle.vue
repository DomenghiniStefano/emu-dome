<script setup lang="ts">
// The resize handle of the layout editors (C09 and C06; frames r07-c06-… and r07-c09-…: «the
// chosen screen» draws a 12 px `focus-ring` square on its bottom-right corner). One finger or the
// mouse drags it to resize the element (the editors' pointer code takes the moves and the release
// from the window; the press is captured here so the pointer stays ours when it leaves it). `x` /
// `y` are the hit area's top-left in px, from `handleAt` (resizeHandle.ts): a control tall on a
// computer, the touch target on the phone, outside the corner where there is room. The square
// stands on the element's corner (`corner`, from the hit area's top-left; there by default), and
// is part of the handle, so a press on it resizes too.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'

const props = defineProps<{ x: number; y: number; corner?: { x: number; y: number } }>()
const emit = defineEmits<{ press: [PointerEvent] }>()
const { t } = useI18n()

const mark = computed(() => ({
  left: `${props.corner?.x ?? 0}px`,
  top: `${props.corner?.y ?? 0}px`,
}))

function press(e: PointerEvent) {
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  emit('press', e)
}
</script>

<template>
  <div
    role="img"
    :aria-label="t('screenEditor.hint.resize')"
    class="absolute size-control cursor-nwse-resize touch-none select-none touch:size-target-touch"
    :style="{ left: `${x}px`, top: `${y}px` }"
    @pointerdown.stop="press"
  >
    <span
      class="absolute size-3 -translate-x-1/2 -translate-y-1/2 bg-focus-ring"
      :style="mark"
      aria-hidden="true"
    ></span>
  </div>
</template>
