<script setup lang="ts">
// A link (Kit «Link»): a <button> that the caller's click takes to the place (the app moves between
// its own places by state, not by URL), so nav.ts reaches it and clicks it on `confirm`. On its own
// (LinkPlacement.Standalone) it carries its arrow: `icon`, `chevron-right` unless the caller passes
// `arrow-right` for a new page. `disabled` is `aria-disabled` and stops the press, like Button's;
// the Kit says it is rare: better not to show it. A page's way back is not a Link (Ridisegno 2 ·
// 05): the AppBar's round «Indietro» (`ed-appbar__back`) or a game's pill (Button `back`).
import type { Component, HTMLAttributes } from 'vue'
import { computed } from 'vue'
import { ChevronRight } from '@lucide/vue'
import { cn } from '@/design-system/lib/cn'
import { LINK_ICON, LinkPlacement, linkVariants } from './variants'

const props = withDefaults(
  defineProps<{
    placement?: LinkPlacement
    /** The arrow of a standalone link. */
    icon?: Component
    disabled?: boolean
    class?: HTMLAttributes['class']
  }>(),
  { placement: LinkPlacement.Inline },
)

const arrow = computed(() =>
  props.placement === LinkPlacement.Standalone ? (props.icon ?? ChevronRight) : undefined,
)

// A press while unavailable stops here, before any listener of the caller's (Button's guard).
function guard(e: MouseEvent) {
  if (!props.disabled) return
  e.preventDefault()
  e.stopImmediatePropagation()
}
</script>

<template>
  <button
    type="button"
    data-slot="ed-link"
    data-ring
    :aria-disabled="disabled ? 'true' : undefined"
    :class="cn(linkVariants({ placement }), props.class)"
    @click.capture="guard"
  >
    <slot />
    <component :is="arrow" v-if="arrow" :class="LINK_ICON" aria-hidden="true" />
  </button>
</template>
