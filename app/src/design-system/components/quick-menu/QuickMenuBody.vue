<script setup lang="ts">
// The quick menu's body (`ed-qm__body`, bundle-aggiunte 616-641): what scrolls between the top and
// the base, its blocks at fixed distances from the top (never leaning on the base, DS.md). With
// more out of sight its edge fades (`is-more`, `is-more-up`) and the base shows the cue, until this
// level has been seen to its end once (`is-seen`, per level: each level mounts its own body, which
// starts unseen). It measures again when its box or its content changes (a list that loads late).
// On the sheet at rest it does not scroll: a drag up on it of 40 or more grows the sheet (bundle.css
// 2937, the card's «foglio trascinabile»), and the press that ends the drag does nothing else.
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { QM_STATE, scrollState } from './qmState'
import { qmBodyVariants } from './variants'

const state = inject(QM_STATE, null)
const el = ref<HTMLElement | null>(null)

function measure() {
  if (!el.value || !state) return
  const s = scrollState(el.value)
  state.more.value = s.more
  state.scrolled.value = s.scrolled
  // Seen only once something was out of sight and the end came into view by a scroll.
  if (s.atEnd && s.scrolled) state.seen.value = true
}
function toEnd() {
  el.value?.scrollTo({ top: el.value.scrollHeight })
}
function toStart() {
  el.value?.scrollTo({ top: 0 })
}

const locked = computed(() => !!state && state.sheet.value && !state.expanded.value)
/** A drag shorter than this is a tap (the handle's too). */
const DRAG_PX = 40
let from: number | null = null
function down(e: PointerEvent) {
  from = locked.value ? e.clientY : null
}
function up(e: PointerEvent) {
  if (from === null || !state) return
  const dy = e.clientY - from
  from = null
  if (dy > -DRAG_PX) return
  state.expanded.value = true
  // The click that ends the drag must not press what is under the finger.
  el.value?.addEventListener('click', swallow, { capture: true, once: true })
  setTimeout(() => el.value?.removeEventListener('click', swallow, { capture: true }), 0)
}
function cancel() {
  from = null
}
function swallow(e: Event) {
  e.stopPropagation()
  e.preventDefault()
}

let resized: ResizeObserver | undefined
let changed: MutationObserver | undefined
/** Watches the box and each block in it, so content arriving late measures again. */
function watchBlocks() {
  if (!resized || !el.value) return
  resized.disconnect()
  resized.observe(el.value)
  for (const child of Array.from(el.value.children)) resized.observe(child)
}
onMounted(async () => {
  if (state) {
    state.seen.value = false
    state.toEnd.value = toEnd
    state.toStart.value = toStart
  }
  await nextTick()
  measure()
  if (!el.value) return
  if (typeof ResizeObserver !== 'undefined') {
    resized = new ResizeObserver(measure)
    watchBlocks()
  }
  if (typeof MutationObserver !== 'undefined') {
    changed = new MutationObserver(() => {
      watchBlocks()
      measure()
    })
    changed.observe(el.value, { childList: true, subtree: true })
  }
})
onBeforeUnmount(() => {
  resized?.disconnect()
  changed?.disconnect()
})
</script>

<template>
  <div
    ref="el"
    data-slot="ed-qm__body"
    :data-seen="state?.seen.value ? '' : undefined"
    :class="qmBodyVariants({ locked, more: state?.more.value ?? 'none' })"
    @scroll.passive="measure"
    @pointerdown="down"
    @pointerup="up"
    @pointercancel="cancel"
  >
    <slot />
  </div>
</template>
