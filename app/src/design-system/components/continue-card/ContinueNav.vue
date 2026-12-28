<script setup lang="ts">
// «Continua a giocare»'s arrows ‹ › (DS.md §4 ContinueCard, `ed-carousel-nav`), for the block's
// head: they scroll the row named by `controls` (ContinueCards' id) a card at a time, each with
// `aria-controls` towards it; at the start ‹ and at the end › are `aria-disabled` (still focusable,
// a press does nothing). On the computer only.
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

// Followed on the row's scroll, its size and its cards' (a card added or removed changes the
// scroll width, not the row's box), and found when it appears after the arrows (the screen's cards
// arriving later).
let watched: HTMLElement | null = null
let sizes: ResizeObserver | undefined
let cards: MutationObserver | undefined
let waiting: MutationObserver | undefined
function observeCards(el: HTMLElement) {
  for (const card of el.children) sizes?.observe(card)
}
function attach(): boolean {
  const el = row()
  if (!el) return false
  watched = el
  el.addEventListener('scroll', update, { passive: true })
  if (typeof ResizeObserver !== 'undefined') {
    sizes = new ResizeObserver(update)
    sizes.observe(el)
    observeCards(el)
  }
  cards = new MutationObserver(() => {
    observeCards(el)
    update()
  })
  cards.observe(el, { childList: true })
  update()
  return true
}
onMounted(() => {
  if (attach()) return
  waiting = new MutationObserver(() => {
    if (attach()) waiting?.disconnect()
  })
  waiting.observe(document.body, { childList: true, subtree: true })
})
onBeforeUnmount(() => {
  watched?.removeEventListener('scroll', update)
  sizes?.disconnect()
  cards?.disconnect()
  waiting?.disconnect()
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
