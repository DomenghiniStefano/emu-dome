<script setup lang="ts">
// A section's page (Kit «SectionPage», `main.ed-page`): its title (`h1`, the page's name through
// `aria-labelledby`), an optional lead under it, the page's actions on the right (the `actions`
// slot: a search field, a button), then its LabelledBlocks in the default slot. It scrolls by
// itself inside the AppShell; `grow` inside something that already scrolls.
//
// On the phone the title is in the AppShell's top bar, so the page does not show its own. In TV,
// at a section's root (`tabTitle`), the tab is the title: the `h1` is there for the screen reader.
import type { HTMLAttributes } from 'vue'
import { computed, useId, useSlots } from 'vue'
import { cn } from '@/design-system/lib/cn'
import {
  PAGE_ACTIONS,
  PAGE_HEAD,
  PAGE_HEAD_TAB,
  PAGE_HEAD_TITLE_ONLY,
  PAGE_LEAD,
  PAGE_TITLE,
  PAGE_TITLE_TAB,
  SectionPageWidth,
  sectionPageVariants,
} from './variants'

const props = withDefaults(
  defineProps<{
    title: string
    /** One line that presents the page, at most 60 characters a line. */
    lead?: string
    width?: SectionPageWidth
    grow?: boolean
    /** TV: the page is a section's root, its tab says its title. */
    tabTitle?: boolean
    class?: HTMLAttributes['class']
  }>(),
  { width: SectionPageWidth.Full },
)
const slots = useSlots()
const titleId = useId()
const titleOnly = computed(() => !props.lead && !slots.actions)
const headClass = computed(() =>
  cn(
    PAGE_HEAD,
    titleOnly.value && PAGE_HEAD_TITLE_ONLY,
    titleOnly.value && props.tabTitle && PAGE_HEAD_TAB,
  ),
)
</script>

<template>
  <main
    data-slot="ed-page"
    :data-width="width"
    :aria-labelledby="titleId"
    :class="cn(sectionPageVariants({ width, grow }), props.class)"
  >
    <div data-slot="ed-page__head" :class="headClass">
      <div>
        <h1
          :id="titleId"
          data-slot="ed-page__title"
          :class="cn(PAGE_TITLE, tabTitle && PAGE_TITLE_TAB)"
        >
          {{ title }}
        </h1>
        <p v-if="lead" data-slot="ed-page__lead" :class="PAGE_LEAD">{{ lead }}</p>
      </div>
      <div v-if="$slots.actions" :class="PAGE_ACTIONS"><slot name="actions" /></div>
    </div>
    <slot />
  </main>
</template>
