<script setup lang="ts">
// The row of tabs (Kit `ed-tabs`). `loop` is off: past the last tab the step leaves the row
// (nav.ts moves on) instead of Reka wrapping to the first. With `TabsOverflow.Scroll` it keeps
// `data-scrolled` / `data-end` (the Kit's `is-scrolled` / `is-end`) as it scrolls and as its size
// changes (the phone turning, the window resizing), for its fades.
import type { HTMLAttributes } from 'vue'
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { TabsList } from 'reka-ui'
import { cn } from '@/design-system/lib/cn'
import { scrollEdges } from './tabs'
import { TabsOverflow, tabsListVariants } from './variants'

const props = withDefaults(
  defineProps<{ overflow?: TabsOverflow; class?: HTMLAttributes['class'] }>(),
  { overflow: TabsOverflow.Fit },
)

const row = ref<InstanceType<typeof TabsList> | null>(null)
const edges = reactive({ scrolled: false, end: true })
function measure() {
  const el = row.value?.$el as HTMLElement | undefined
  if (!el || props.overflow !== TabsOverflow.Scroll) return
  Object.assign(edges, scrollEdges(el.scrollLeft, el.clientWidth, el.scrollWidth))
}
let resized: ResizeObserver | undefined
onMounted(() => {
  measure()
  const el = row.value?.$el as HTMLElement | undefined
  if (el && typeof ResizeObserver !== 'undefined') {
    resized = new ResizeObserver(measure)
    resized.observe(el)
  }
})
onBeforeUnmount(() => resized?.disconnect())
</script>

<template>
  <TabsList
    ref="row"
    data-slot="ed-tabs"
    :loop="false"
    :data-scrolled="edges.scrolled ? '' : undefined"
    :data-end="edges.end ? '' : undefined"
    :class="cn(tabsListVariants({ overflow }), props.class)"
    @scroll.passive="measure"
  >
    <slot />
  </TabsList>
</template>
