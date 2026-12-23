<script setup lang="ts" generic="T extends BannerStackItem">
// The stack of a page's banners (Kit `ed-banners`): at most two shown, the most serious on top and
// between equals the newest; from the third a Low «N altri avvisi» (the design system's text for
// that count), which shows them all. The button then goes,
// so the focus moves to the first control of the first banner it showed (else the stack's first;
// with none in the stack, the control a step down from it reaches, as nav.ts would).
// The default slot draws one item as its Banner.
import { computed, nextTick, ref } from 'vue'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import type { BannerStackItem } from './banner'
import { useDsTexts } from '@/design-system/lib/texts'
import { activeScopeRoot, focusBelow } from '@/nav'
import { stackBanners } from './banner'
import { BANNER_STACK, BANNER_STACK_MORE } from './variants'

const props = defineProps<{
  items: readonly T[]
}>()
defineSlots<{ default?: (props: { item: T }) => unknown }>()

const texts = useDsTexts()
const all = ref(false)
const stack = computed(() => stackBanners(props.items, all.value))
const root = ref<HTMLElement | null>(null)

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
async function showAll() {
  const before = new Set(stack.value.shown.map(i => String(i.key)))
  // Read while «N altri avvisi» still has the focus: once it is gone no scope holds it.
  const within = activeScopeRoot()
  all.value = true
  await nextTick()
  const items = [...(root.value?.querySelectorAll<HTMLElement>('[data-banner-key]') ?? [])]
  const first = items.find(el => !before.has(el.dataset.bannerKey ?? ''))
  const target =
    first?.querySelector<HTMLElement>(FOCUSABLE) ??
    root.value?.querySelector<HTMLElement>(FOCUSABLE)
  if (target) target.focus()
  else if (root.value && within) focusBelow(root.value, within)
}
</script>

<template>
  <div ref="root" data-slot="ed-banners" :class="BANNER_STACK">
    <div v-for="item in stack.shown" :key="item.key" class="contents" :data-banner-key="item.key">
      <slot :item="item" />
    </div>
    <Button
      v-if="stack.hidden > 0"
      :emphasis="ButtonEmphasis.Low"
      :size="ButtonSize.Small"
      :class="BANNER_STACK_MORE"
      @click="showAll"
      >{{ texts.bannersMore(stack.hidden) }}</Button
    >
  </div>
</template>
