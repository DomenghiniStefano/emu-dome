<script setup lang="ts">
// A tab (Kit `ed-tab`): one or two words, and a Count badge in the slot if needed. The current one
// is always brought whole into view (a row that scrolls). `disabled`: `aria-disabled`, never
// `disabled` (nav.ts skips it, a screen reader finds it); a press, Enter and Space do nothing.
// The Kit says such a tab is rarely shown at all.
import type { HTMLAttributes } from 'vue'
import { onMounted, ref, watch } from 'vue'
import { TabsTrigger, injectTabsRootContext } from 'reka-ui'
import { cn } from '@/design-system/lib/cn'
import { TAB } from './variants'

const props = defineProps<{
  value: string | number
  disabled?: boolean
  class?: HTMLAttributes['class']
}>()

const tabs = injectTabsRootContext()
const tab = ref<InstanceType<typeof TabsTrigger> | null>(null)
// Only the row scrolls (never the page, as scrollIntoView would), on the press and at the start.
function reveal() {
  const el = tab.value?.$el as HTMLElement | undefined
  const row = el?.closest<HTMLElement>('[data-slot="ed-tabs"]')
  if (!el || !row || tabs.modelValue.value !== props.value) return
  const [t, r] = [el.getBoundingClientRect(), row.getBoundingClientRect()]
  const pad = parseFloat(getComputedStyle(row).scrollPaddingLeft) || 0
  if (t.left < r.left + pad) row.scrollLeft -= r.left + pad - t.left
  else if (t.right > r.right - pad) row.scrollLeft += t.right - (r.right - pad)
}
watch(() => tabs.modelValue.value, reveal, { flush: 'post' })
onMounted(reveal)

// Reka chooses a tab on the mouse's press and on Enter / Space: an unavailable one stops them
// here, before Reka's own listeners.
function guard(e: Event) {
  if (!props.disabled) return
  if (e instanceof KeyboardEvent && e.key !== 'Enter' && e.key !== ' ') return
  e.preventDefault()
  e.stopImmediatePropagation()
}
</script>

<template>
  <TabsTrigger
    ref="tab"
    data-slot="ed-tab"
    data-ring="inset"
    :value="value"
    :aria-disabled="disabled ? 'true' : undefined"
    :class="cn(TAB, props.class)"
    @mousedown.capture="guard"
    @keydown.capture="guard"
    @click.capture="guard"
  >
    <slot />
  </TabsTrigger>
</template>
