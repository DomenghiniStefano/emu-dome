<script setup lang="ts">
// A badge (Kit «Badge»): a <span>, not focusable. Its words come from the caller, translated; a
// state draws its own icon (some colour blindness puts the warning's orange near the amber). With
// `count` it is the Count badge and writes the number itself.
import type { HTMLAttributes } from 'vue'
import { computed } from 'vue'
import { CircleCheck, CircleX, TriangleAlert } from '@lucide/vue'
import { cn } from '@/design-system/lib/cn'
import { TAG_ICON } from '@/design-system/components/tag'
import { BADGE_ICON_TONE, BadgeTone, badgeCount, badgeVariants } from './variants'

const props = withDefaults(
  defineProps<{
    tone?: BadgeTone
    /** A number: the Count badge. */
    count?: number
    class?: HTMLAttributes['class']
  }>(),
  { tone: BadgeTone.Neutral },
)

const ICONS = {
  [BadgeTone.Success]: CircleCheck,
  [BadgeTone.Warning]: TriangleAlert,
  [BadgeTone.Danger]: CircleX,
} as const

const shown = computed(() => (props.count === undefined ? props.tone : BadgeTone.Count))
const state = computed(() =>
  shown.value === BadgeTone.Success ||
  shown.value === BadgeTone.Warning ||
  shown.value === BadgeTone.Danger
    ? shown.value
    : undefined,
)
</script>

<template>
  <span data-slot="ed-badge" :class="cn(badgeVariants({ tone: shown }), props.class)">
    <component
      :is="ICONS[state]"
      v-if="state"
      :class="cn(TAG_ICON, BADGE_ICON_TONE[state])"
      aria-hidden="true"
    />
    <template v-if="count !== undefined">{{ badgeCount(count) }}</template>
    <slot v-else />
  </span>
</template>
