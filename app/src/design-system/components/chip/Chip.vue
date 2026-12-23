<script setup lang="ts">
// A filter that turns on and off, in a row (Kit «Chip»): the library's consoles, an export's
// formats. Several can be on together; none on means everything, so there is no «Tutti» chip. The
// name in the slot (in full where there is room: Game Boy Advance; the short one on the phone), an
// optional `count` after it. A native <button> with `aria-pressed` (`v-model`): nav.ts reaches it,
// A or a press toggles it; never the focus passing over it.
// `disabled`: `aria-disabled` (a press does nothing, nav.ts skips it), the reason under the row tied
// with `aria-describedby` (Unavailable gives the id).
import { Check } from '@lucide/vue'
import { CHIP, CHIP_COUNT, CHIP_TICK } from './variants'

const props = defineProps<{ count?: number; disabled?: boolean }>()
const on = defineModel<boolean>({ default: false })

function toggle(e: MouseEvent) {
  if (props.disabled) {
    e.preventDefault()
    e.stopImmediatePropagation()
    return
  }
  on.value = !on.value
}
</script>

<template>
  <button
    type="button"
    data-slot="ed-chip"
    data-ring
    :aria-pressed="on ? 'true' : 'false'"
    :aria-disabled="disabled ? 'true' : undefined"
    :class="CHIP"
    @click.capture="toggle"
  >
    <Check v-if="on" :class="CHIP_TICK" aria-hidden="true" />
    <span><slot /></span>
    <span v-if="count !== undefined" data-slot="ed-chip__count" :class="CHIP_COUNT">{{
      count
    }}</span>
  </button>
</template>
