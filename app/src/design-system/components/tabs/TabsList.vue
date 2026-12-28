<script setup lang="ts">
// The row of tabs (Kit `ed-seg ed-seg--tabs`, Ridisegno 2 · 03): `role="tablist"`, one Tab stop
// (Reka's roving `tabindex`), the arrows move between the tabs. `loop` is off: past the last tab the
// step leaves the row (nav.ts moves on) instead of Reka wrapping to the first.
// `TabsOverflow.Fit` (up to four): `ed-seg--block` on the phone; `TabsOverflow.Scroll` (five or more,
// or four that do not fit): inside the still `ed-tabrail`, the pills scrolling with their fades.
import type { HTMLAttributes } from 'vue'
import { computed } from 'vue'
import { TabsList } from 'reka-ui'
import { cn } from '@/design-system/lib/cn'
import { TAB_RAIL, TabsOverflow, tabsListVariants } from './variants'

const props = withDefaults(
  defineProps<{ overflow?: TabsOverflow; class?: HTMLAttributes['class'] }>(),
  { overflow: TabsOverflow.Fit },
)
// Its attributes (the row's `aria-label`) go to the tablist, not to the rail around it.
defineOptions({ inheritAttrs: false })
const rail = computed(() => props.overflow === TabsOverflow.Scroll)
</script>

<template>
  <div v-if="rail" data-slot="ed-tabrail" :class="cn(TAB_RAIL, props.class)">
    <TabsList
      data-slot="ed-seg"
      data-seg="tabs"
      v-bind="$attrs"
      :loop="false"
      :class="tabsListVariants({ overflow })"
    >
      <slot />
    </TabsList>
  </div>
  <TabsList
    v-else
    data-slot="ed-seg"
    data-seg="tabs"
    data-block
    v-bind="$attrs"
    :loop="false"
    :class="cn(tabsListVariants({ overflow }), props.class)"
  >
    <slot />
  </TabsList>
</template>
