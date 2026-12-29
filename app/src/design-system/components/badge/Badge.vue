<script setup lang="ts">
// A badge (Kit «Badge»): a <span>, not focusable. Its words come from the caller, translated; a
// state draws its own icon (some colour blindness puts the warning's orange near the amber). A
// number of new things is not a Badge (Ridisegno 2 · 05: the package's counts are `ed-btn__badge`,
// `ed-nav__badge`, `ed-modcount`, `ed-seg__count`).
import type { HTMLAttributes } from 'vue'
import { computed } from 'vue'
import { CircleCheck, CircleX, TriangleAlert } from '@lucide/vue'
import { cn } from '@/design-system/lib/cn'
import { TAG_ICON } from '@/design-system/components/tag'
import { BADGE_ICON_TONE, BadgeTone, badgeVariants } from './variants'

const props = withDefaults(
  defineProps<{
    tone?: BadgeTone
    class?: HTMLAttributes['class']
  }>(),
  { tone: BadgeTone.Neutral },
)

const ICONS = {
  [BadgeTone.Success]: CircleCheck,
  [BadgeTone.Warning]: TriangleAlert,
  [BadgeTone.Danger]: CircleX,
} as const

const state = computed(() =>
  props.tone === BadgeTone.Success ||
  props.tone === BadgeTone.Warning ||
  props.tone === BadgeTone.Danger
    ? props.tone
    : undefined,
)
</script>

<template>
  <span data-slot="ed-badge" :class="cn(badgeVariants({ tone }), props.class)">
    <component
      :is="ICONS[state]"
      v-if="state"
      :class="cn(TAG_ICON, BADGE_ICON_TONE[state])"
      aria-hidden="true"
    />
    <slot />
  </span>
</template>
