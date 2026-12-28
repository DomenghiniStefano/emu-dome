<script setup lang="ts">
// The sheet's handle (`ed-qm__handle`, bundle-aggiunte 1059): a button across its top, «Allarga il
// menu» / «Riduci il menu». A tap switches; a drag up of 40 or more shows all of the menu, a drag
// down makes it smaller again or, at 66 %, closes the menu (`dismiss`). nav.ts never lands on it
// (`tabindex -1`): the controller has the whole menu in reach without it.
import { computed, ref } from 'vue'
import { useDsTexts } from '@/design-system/lib/texts'
import { QM_HANDLE } from './variants'

const expanded = defineModel<boolean>({ default: false })
const emit = defineEmits<{ dismiss: [] }>()
const texts = useDsTexts()
const name = computed(() => (expanded.value ? texts.value.qmCollapse : texts.value.qmExpand))

/** A drag shorter than this is a tap. */
const DRAG_PX = 40
const from = ref<number | null>(null)
let dragged = false

function down(e: PointerEvent) {
  from.value = e.clientY
  dragged = false
  ;(e.currentTarget as HTMLElement | null)?.setPointerCapture?.(e.pointerId)
}
function up(e: PointerEvent) {
  if (from.value === null) return
  const dy = e.clientY - from.value
  from.value = null
  if (Math.abs(dy) < DRAG_PX) return
  dragged = true
  if (dy < 0) expanded.value = true
  else if (expanded.value) expanded.value = false
  else emit('dismiss')
}
function click() {
  if (dragged) {
    dragged = false
    return
  }
  expanded.value = !expanded.value
}
</script>

<template>
  <button
    type="button"
    data-slot="ed-qm__handle"
    tabindex="-1"
    :aria-label="name"
    :aria-expanded="expanded ? 'true' : 'false'"
    :class="QM_HANDLE"
    @pointerdown="down"
    @pointerup="up"
    @pointercancel="from = null"
    @click="click"
  />
</template>
