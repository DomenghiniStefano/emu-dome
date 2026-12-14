<script setup lang="ts">
// A link (Kit «Link»). With `href` an <a>; without, a <button> that the caller's click takes to the
// place (the app moves between its own places by state, not by URL). Either way nav.ts reaches it
// and clicks it on `confirm`. On its own (LinkPlacement.Standalone) it carries its arrow: `icon`,
// `chevron-right` unless the caller passes `arrow-right` for a new page. `disabled` is
// `aria-disabled` and drops the click, like Button's; the Kit says it is rare: better not to show it.
import type { Component, HTMLAttributes } from 'vue'
import { computed, useAttrs } from 'vue'
import { ChevronRight } from '@lucide/vue'
import { cn } from '@/design-system/lib/cn'
import { LinkPlacement, linkVariants } from './variants'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    placement?: LinkPlacement
    href?: string
    /** The arrow of a standalone link. */
    icon?: Component
    disabled?: boolean
    class?: HTMLAttributes['class']
  }>(),
  { placement: LinkPlacement.Inline },
)
const attrs = useAttrs()

const bound = computed(() =>
  props.disabled
    ? Object.fromEntries(Object.entries(attrs).filter(([k]) => k !== 'onClick'))
    : attrs,
)
const arrow = computed(() =>
  props.placement === LinkPlacement.Standalone ? (props.icon ?? ChevronRight) : undefined,
)
</script>

<template>
  <component
    :is="href === undefined ? 'button' : 'a'"
    :type="href === undefined ? 'button' : undefined"
    :href="disabled ? undefined : href"
    data-slot="link"
    data-ring
    :aria-disabled="disabled ? 'true' : undefined"
    v-bind="bound"
    :class="cn(linkVariants({ placement }), props.class)"
  >
    <slot />
    <component :is="arrow" v-if="arrow" size="1em" class="icon" aria-hidden="true" />
  </component>
</template>
