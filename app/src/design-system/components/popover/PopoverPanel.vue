<script setup lang="ts">
// The Popover's panel (Kit `ed-popover`): an optional head (`title`), the body (default slot:
// controls with GroupLabels, or a List) and an optional foot (`foot` slot: one Low action,
// «Ripristina»). Popover puts it under Reka's PopoverContent (`as-child`), which names it by its
// title; there it is a nav scope (nav.ts): the steps stay inside, B closes it. `full`: the phone's
// whole useful width inside the container the screen places (the screens editor). The Kit draws
// it at rest.
import type { HTMLAttributes } from 'vue'
import { onMounted, useId, useTemplateRef } from 'vue'
import { injectPopoverRootContext } from 'reka-ui'
import { useNavScope } from '@/nav'
import { cn } from '@/design-system/lib/cn'
import { Surface } from '@/design-system/lib/surface'
import {
  POPOVER_BODY,
  POPOVER_FOOT,
  POPOVER_HEAD,
  POPOVER_BODY_STRETCH,
  POPOVER_TITLE,
  popoverVariants,
} from './variants'

// Ridisegno 20 (the screens editor, frames r07-c09-…): the `action` slot puts one Low Small button
// at the head's end, after the title («Riduci»; drawn only with a `title`, the head's); `stretch`: the body has no height of its own and
// takes what the panel leaves it, scrolling inside a panel whose height the screen sets (bundle.css
// has the body's `max-height: var(--container-xs)`, the frames write `max-height: none`).
const props = defineProps<{
  title?: string
  full?: boolean
  stretch?: boolean
  /** Ridisegno 29: 512 wide (the game toolbar's «Salvataggi» and «Velocità»). */
  wide?: boolean
  class?: HTMLAttributes['class']
}>()

const root = useTemplateRef<HTMLElement>('root')
const reka = injectPopoverRootContext(null)
const titleId = useId()
// Reka names its content by its trigger, and its attribute wins over ours (`as-child`); the button
// is not Reka's trigger (Popover), so the panel is named by its title here, once drawn. Reka's
// value never changes, so Vue never writes it again.
onMounted(() => {
  if (reka && props.title) root.value?.setAttribute('aria-labelledby', titleId)
})
if (reka) useNavScope(root, { back: () => reka.onOpenChange(false) })
</script>

<template>
  <div
    ref="root"
    data-slot="ed-popover"
    role="dialog"
    :aria-labelledby="title ? titleId : undefined"
    :data-surface="Surface.Overlay"
    :class="cn(popoverVariants({ full, wide }), props.class)"
  >
    <div v-if="title" data-slot="ed-popover__head" :class="POPOVER_HEAD">
      <h2 :id="titleId" data-slot="ed-popover__title" :class="POPOVER_TITLE">{{ title }}</h2>
      <slot name="action" />
    </div>
    <div data-slot="ed-popover__body" :class="cn(POPOVER_BODY, stretch && POPOVER_BODY_STRETCH)">
      <slot />
    </div>
    <div v-if="$slots.foot" data-slot="ed-popover__foot" :class="POPOVER_FOOT">
      <slot name="foot" />
    </div>
  </div>
</template>
