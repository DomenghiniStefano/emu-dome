<script setup lang="ts">
// The group of a choice's cards (Kit «Card», choice): Reka's RadioGroupRoot with no orientation
// and no loop, its ChoiceCards `as-child` under RadioGroupItem. The d-pad (and the arrows) move
// the focus over the grid as nav.ts steps, spatially; A (Enter) chooses the focused card with a
// click (Kit «La croce sposta il focus, A sceglie»). Reka's own roving would move along the DOM
// order and choose on every arrow: the arrows are taken here, before it, and sent to nav.ts.
// Ridisegno 2 · 03: `columns` makes it the package's `ed-choices` (4, `--3`, `--5` columns on the
// desktop and in TV, a strip that scrolls on the phone, the chosen card in view at the mount).
import type { RadioGroupRootEmits, RadioGroupRootProps } from 'reka-ui'
import { RadioGroupRoot, useForwardPropsEmits } from 'reka-ui'
import { computed, onMounted, ref } from 'vue'
import { dispatchNav, keyToNav } from '@/nav'
import { revealChosen } from './choices'
import { type ChoicesColumns, choicesVariants } from './variants'

const props = withDefaults(
  defineProps<Omit<RadioGroupRootProps, 'orientation' | 'loop'> & { columns?: ChoicesColumns }>(),
  { required: false, disabled: false, columns: undefined },
)
const emits = defineEmits<RadioGroupRootEmits>()
const reka = computed(() => {
  const rest: { -readonly [K in keyof typeof props]?: (typeof props)[K] } = { ...props }
  delete rest.columns
  return rest
})
const forwarded = useForwardPropsEmits(reka, emits)
const grid = computed(() =>
  props.columns === undefined ? undefined : choicesVariants({ columns: props.columns }),
)

const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']
function arrows(e: KeyboardEvent) {
  if (!ARROWS.includes(e.code)) return
  // Read before preventDefault: keyToNav drops an arrow a control already handled.
  const action = keyToNav(e)
  e.preventDefault()
  e.stopPropagation()
  if (action) dispatchNav(action)
}

const root = ref<{ $el: HTMLElement }>()
// A scroll only, never a focus move (nothing the user did not cause takes the focus at mount).
onMounted(() => {
  if (grid.value && root.value) revealChosen(root.value.$el)
})
</script>

<template>
  <RadioGroupRoot
    ref="root"
    v-bind="forwarded"
    :loop="false"
    :data-slot="grid ? 'ed-choices' : 'ed-choicegroup'"
    :class="grid"
    @keydown.capture="arrows"
  >
    <slot />
  </RadioGroupRoot>
</template>
