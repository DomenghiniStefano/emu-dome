<script setup lang="ts">
// The cross (Kit `.ed-pad__dpad`): one piece, an arrow in each arm; `held` lights those arms (two at
// once on a diagonal). The screen's handlers fall through to the box, which takes the touch on the
// whole square (components/touch reads the direction). Hidden from a screen reader.
import { computed, useId } from 'vue'
import { PAD_ARMS, PAD_CROSS, PAD_DPAD_BOX, PAD_LINE, type PadDirection } from './padShapes'
import {
  PAD_ARROW,
  PAD_CROSS_EDGE,
  PAD_CROSS_FILL,
  PAD_DPAD_SVG,
  padArmVariants,
  padDpadVariants,
} from './variants'

const props = withDefaults(defineProps<{ held?: readonly PadDirection[] }>(), { held: () => [] })
const clip = `pad-cross-${useId()}`
const lit = computed(() => new Set(props.held))
</script>

<template>
  <div data-slot="pad__dpad" aria-hidden="true" :class="padDpadVariants({ held: lit.size > 0 })">
    <svg :viewBox="`0 0 ${PAD_DPAD_BOX} ${PAD_DPAD_BOX}`" :class="PAD_DPAD_SVG">
      <clipPath :id="clip"><path :d="PAD_CROSS" /></clipPath>
      <path :d="PAD_CROSS" :class="PAD_CROSS_FILL" />
      <path
        v-for="a in PAD_ARMS"
        :key="a.dir"
        :d="a.arm"
        :clip-path="`url(#${clip})`"
        :data-held="lit.has(a.dir) || undefined"
        :class="padArmVariants({ held: lit.has(a.dir) })"
      />
      <path
        :d="PAD_CROSS"
        :stroke-width="PAD_LINE"
        stroke-linejoin="round"
        :class="PAD_CROSS_EDGE"
      />
      <path v-for="a in PAD_ARMS" :key="a.dir" :d="a.arrow" :class="PAD_ARROW" />
    </svg>
  </div>
</template>
