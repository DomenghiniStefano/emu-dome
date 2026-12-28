<script setup lang="ts">
// «Continua a giocare»'s arrows ‹ › (DS.md §4 ContinueCard, `ed-carousel-nav`), for the block's
// head: they scroll the row named by `controls` (ContinueCards' id) a card at a time, each with
// `aria-controls` towards it; at the start ‹ and at the end › are `aria-disabled` (still focusable,
// a press does nothing). Followed on the row's scroll and size. On the computer only.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { useDsTexts } from '@/design-system/lib/texts'
import { carouselEnds, carouselStep } from './carousel'
import { CONTINUE_NAV, CONTINUE_NAV_BUTTON } from './variants'

const props = defineProps<{ controls: string }>()
const texts = useDsTexts()
const atStart = ref(true)
const atEnd = ref(true)

const row = () => document.getElementById(props.controls)
function update() {
  const el = row()
  if (!el) return
  const ends = carouselEnds(el.scrollLeft, el.clientWidth, el.scrollWidth)
  atStart.value = ends.start
  atEnd.value = ends.end
}
function scroll(dir: -1 | 1) {
  const el = row()
  if (!el) return
  el.scrollBy({ left: dir * carouselStep(el) })
}

let watched: HTMLElement | null = null
let sizes: ResizeObserver | undefined
onMounted(() => {
  watched = row()
  if (!watched) return
  watched.addEventListener('scroll', update, { passive: true })
  if (typeof ResizeObserver !== 'undefined') {
    sizes = new ResizeObserver(update)
    sizes.observe(watched)
  }
  update()
})
onBeforeUnmount(() => {
  watched?.removeEventListener('scroll', update)
  sizes?.disconnect()
})
</script>

<template>
  <div data-slot="ed-carousel-nav" :class="CONTINUE_NAV">
    <Button
      :emphasis="ButtonEmphasis.Medium"
      :icon="ChevronLeft"
      :label="texts.carouselBack"
      :aria-controls="controls"
      :disabled="atStart"
      :class="CONTINUE_NAV_BUTTON"
      @click="scroll(-1)"
    />
    <Button
      :emphasis="ButtonEmphasis.Medium"
      :icon="ChevronRight"
      :label="texts.carouselForward"
      :aria-controls="controls"
      :disabled="atEnd"
      :class="CONTINUE_NAV_BUTTON"
      @click="scroll(1)"
    />
  </div>
</template>
