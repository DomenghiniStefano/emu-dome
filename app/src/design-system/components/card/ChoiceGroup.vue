<script setup lang="ts">
// The group of a choice's cards (Kit «Card», choice): Reka's RadioGroupRoot with no orientation
// and no loop, its ChoiceCards `as-child` under RadioGroupItem. The d-pad (and the arrows) move
// the focus over the grid as nav.ts steps, spatially; A (Enter) chooses the focused card with a
// click (Kit «La croce sposta il focus, A sceglie»). Reka's own roving would move along the DOM
// order and choose on every arrow: the arrows are taken here, before it, and sent to nav.ts.
import type { RadioGroupRootEmits, RadioGroupRootProps } from 'reka-ui'
import { RadioGroupRoot, useForwardPropsEmits } from 'reka-ui'
import { dispatchNav, keyToNav } from '@/nav'

const props = withDefaults(defineProps<Omit<RadioGroupRootProps, 'orientation' | 'loop'>>(), {
  required: false,
  disabled: false,
})
const emits = defineEmits<RadioGroupRootEmits>()
const forwarded = useForwardPropsEmits(props, emits)

const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']
function arrows(e: KeyboardEvent) {
  if (!ARROWS.includes(e.code)) return
  // Read before preventDefault: keyToNav drops an arrow a control already handled.
  const action = keyToNav(e)
  e.preventDefault()
  e.stopPropagation()
  if (action) dispatchNav(action)
}
</script>

<template>
  <RadioGroupRoot
    v-bind="forwarded"
    :loop="false"
    data-slot="ed-choicegroup"
    @keydown.capture="arrows"
  >
    <slot />
  </RadioGroupRoot>
</template>
