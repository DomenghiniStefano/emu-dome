<script setup lang="ts" generic="T extends BannerStackItem">
// The stack of a page's banners (Kit `ed-banners`): at most two shown, the most serious on top and
// between equals the newest; from the third a Low «N altri avvisi» (`more`, the caller's
// translation of `ds.banners.more` for that count), which shows them all. The default slot draws
// one item as its Banner.
import { computed, ref } from 'vue'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import type { BannerStackItem } from './variants'
import { BANNER_STACK, BANNER_STACK_MORE, stackBanners } from './variants'

const props = defineProps<{
  items: readonly T[]
  /** «N altri avvisi» for `hidden` notices not shown. */
  more: (hidden: number) => string
}>()
defineSlots<{ default?: (props: { item: T }) => unknown }>()

const all = ref(false)
const stack = computed(() => stackBanners(props.items, all.value))
</script>

<template>
  <div data-slot="banners" :class="BANNER_STACK">
    <template v-for="item in stack.shown" :key="item.key">
      <slot :item="item" />
    </template>
    <Button
      v-if="stack.hidden > 0"
      :emphasis="ButtonEmphasis.Low"
      :size="ButtonSize.Small"
      :class="BANNER_STACK_MORE"
      @click="all = true"
      >{{ more(stack.hidden) }}</Button
    >
  </div>
</template>
