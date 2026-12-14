<script setup lang="ts" generic="T extends BannerStackItem">
// The stack of a page's banners (Kit `ed-banners`): at most two shown, the most serious on top and
// between equals the newest; from the third a Low «N altri avvisi» (`more`, the caller's
// translation of `ds.banners.more` for that count), which shows them all. The button then goes,
// so the focus moves to the first control of the first banner it showed (else the stack's first).
// The default slot draws one item as its Banner.
import { computed, nextTick, ref } from 'vue'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import type { BannerStackItem } from './banner'
import { stackBanners } from './banner'
import { BANNER_STACK, BANNER_STACK_MORE } from './variants'

const props = defineProps<{
  items: readonly T[]
  /** «N altri avvisi» for `hidden` notices not shown. */
  more: (hidden: number) => string
}>()
defineSlots<{ default?: (props: { item: T }) => unknown }>()

const all = ref(false)
const stack = computed(() => stackBanners(props.items, all.value))
const root = ref<HTMLElement | null>(null)

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
async function showAll() {
  const before = new Set(stack.value.shown.map(i => String(i.key)))
  all.value = true
  await nextTick()
  const items = [...(root.value?.querySelectorAll<HTMLElement>('[data-banner-key]') ?? [])]
  const first = items.find(el => !before.has(el.dataset.bannerKey ?? ''))
  const target =
    first?.querySelector<HTMLElement>(FOCUSABLE) ??
    root.value?.querySelector<HTMLElement>(FOCUSABLE)
  target?.focus()
}
</script>

<template>
  <div ref="root" data-slot="banners" :class="BANNER_STACK">
    <div v-for="item in stack.shown" :key="item.key" class="contents" :data-banner-key="item.key">
      <slot :item="item" />
    </div>
    <Button
      v-if="stack.hidden > 0"
      :emphasis="ButtonEmphasis.Low"
      :size="ButtonSize.Small"
      :class="BANNER_STACK_MORE"
      @click="showAll"
      >{{ more(stack.hidden) }}</Button
    >
  </div>
</template>
