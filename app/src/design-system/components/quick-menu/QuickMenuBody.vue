<script setup lang="ts">
// The quick menu's body (`ed-qm__body`, bundle-aggiunte 616-641): what scrolls between the top and
// the base. With more out of sight its edge fades (`is-more`, `is-more-up`) and the base shows the
// cue, until the end has been seen once. `end`: the first level leans on the base, and opens
// scrolled to its end when it does not fit.
import { inject, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { QM_STATE, scrollState } from './qmState'
import { qmBodyVariants } from './variants'

const props = defineProps<{ end?: boolean }>()
const state = inject(QM_STATE, null)
const el = ref<HTMLElement | null>(null)

function measure() {
  if (!el.value || !state) return
  const s = scrollState(el.value)
  state.more.value = s.more
  state.scrolled.value = s.scrolled
  if (s.atEnd) state.seen.value = true
}
function toEnd() {
  el.value?.scrollTo({ top: el.value.scrollHeight })
}
let watcher: ResizeObserver | undefined
onMounted(async () => {
  if (state) state.toEnd.value = toEnd
  await nextTick()
  if (props.end && el.value) el.value.scrollTop = el.value.scrollHeight
  measure()
  if (typeof ResizeObserver !== 'undefined' && el.value) {
    watcher = new ResizeObserver(measure)
    watcher.observe(el.value)
  }
})
onBeforeUnmount(() => watcher?.disconnect())
</script>

<template>
  <div
    ref="el"
    data-slot="ed-qm__body"
    :class="qmBodyVariants({ end: !!end, more: state?.more.value ?? 'none' })"
    @scroll.passive="measure"
  >
    <slot />
  </div>
</template>
