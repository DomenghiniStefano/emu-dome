<script setup lang="ts">
// The resize handle of the layout editors (C09 and C06): a small squared grip, glass with an accent
// edge and the resize mark in it, just outside the picked element's bottom-right corner. One
// finger or the mouse drags it to resize the element (the editors' pointer code takes the moves
// and the release from the window; the press is captured here so the pointer stays ours when it
// leaves the grip). `x` / `y` are the hit area's top-left in px, from `handleAt`
// (resizeHandle.ts). The hit area is the control size on a computer and the phone's 44 on touch;
// the grip is smaller inside it. The icon's stroke is the opaque accent.
import { MoveDiagonal2 } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'

defineProps<{ x: number; y: number }>()
const emit = defineEmits<{ press: [PointerEvent] }>()
const { t } = useI18n()

function press(e: PointerEvent) {
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  emit('press', e)
}
</script>

<template>
  <div
    role="img"
    :aria-label="t('screenEditor.hint.resize')"
    class="absolute flex size-legacy-control cursor-nwse-resize touch-none items-center justify-center select-none touch:size-legacy-touch"
    :style="{ left: `${x}px`, top: `${y}px` }"
    @pointerdown.stop="press"
  >
    <span
      class="legacy-glass-thick flex size-legacy-20 items-center justify-center rounded-legacy-control border border-legacy-accent touch:size-legacy-32"
      aria-hidden="true"
    >
      <MoveDiagonal2
        class="size-legacy-12 text-legacy-accent touch:size-legacy-16"
        :stroke-width="1.75"
      />
    </span>
  </div>
</template>
