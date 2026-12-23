<script setup lang="ts">
// The keys' bar (Kit «ButtonBar»): which keys of the device in use do something on this screen,
// each a ButtonHint. Not a control: it never takes the focus and is not announced at each change
// (no live region); every action it names has a control of its own. A group named by `label`
// («Tasti»). At most five hints, in the order Confirm (A), the screen's actions (X, Y, Start),
// Back (B), then the navigation (the d-pad, L2 / R2); the screen chooses them, and the keys'
// names (the connected controller's, lib/padGlyphs.ts) through Kbd.
import type { HTMLAttributes } from 'vue'
import { cn } from '@/design-system/lib/cn'
import { ButtonBarForm, buttonBarVariants } from './variants'

const props = withDefaults(
  defineProps<{
    label: string
    form?: ButtonBarForm
    /** Over a veil (a Dialog in TV, the search): above it, its words in `ink`. */
    onScrim?: boolean
    class?: HTMLAttributes['class']
  }>(),
  { form: ButtonBarForm.Bar },
)
</script>

<template>
  <div
    data-slot="ed-hints"
    role="group"
    :aria-label="label"
    :data-on-scrim="onScrim ? '' : undefined"
    :class="cn(buttonBarVariants({ form, onScrim }), props.class)"
  >
    <slot />
  </div>
</template>
