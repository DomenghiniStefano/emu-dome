<script setup lang="ts">
// A section's page (Kit «SectionPage», `main.ed-page`): its title (`h1`, the page's name through
// `aria-labelledby`), an optional lead under it, the page's actions on the right (the `actions`
// slot: a search field, a button), then its LabelledBlocks in the default slot. It scrolls by
// itself inside the AppShell; `grow` inside something that already scrolls.
//
// On the phone the title is in the AppShell's top bar, so the page does not show its own. In TV,
// at a section's root (`tabTitle`), the tab is the title: the `h1` is there for the screen reader.
//
// Ridisegno 26: a page reached from another page of the section (Impostazioni › Spazio) has its way
// back on top (`back`: the words, `ed-hero__back`, `back` emitted; hidden in TV, where B goes back),
// and shows its own title on the phone too, since the top bar says the section's. `as`: its
// element, `div` inside a page that is already the `main`.
import type { HTMLAttributes } from 'vue'
import { useId, useSlots } from 'vue'
import { cn } from '@/design-system/lib/cn'
import { Link, LinkPlacement } from '@/design-system/components/link'
import {
  PAGE_ACTIONS,
  PAGE_BACK,
  PAGE_TITLE_SUB,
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
    /** The way back's words (the page it goes back to): a page under another one. */
    back?: string
    /** Ridisegno 24: its own title on the phone too, with no way back (a search's results,
     * r11 «Ricerca nelle impostazioni» -p: «Risultati per «…»» under the field). */
    ownTitle?: boolean
    as?: string
    class?: HTMLAttributes['class']
  }>(),
  { width: SectionPageWidth.Full, as: 'main' },
)
defineEmits<{ back: [] }>()
const slots = useSlots()
const titleId = useId()
// Ridisegno 23: read at every render, not cached: `useSlots()` is not reactive, so a computed kept
// the head of the first render when a screen gives `actions` only in some layouts (the Cloud's
// account line: in the head on the desktop, a row of the page on the phone).
const headClass = () => {
  const titleOnly = !props.lead && !slots.actions
  return cn(
    PAGE_HEAD,
    titleOnly && !props.back && !props.ownTitle && PAGE_HEAD_TITLE_ONLY,
    titleOnly && props.tabTitle && PAGE_HEAD_TAB,
  )
}
</script>

<template>
  <component
    :is="as"
    data-slot="ed-page"
    :data-width="width"
    :aria-labelledby="titleId"
    :class="cn(sectionPageVariants({ width, grow }), props.class)"
  >
    <Link
      v-if="back"
      data-slot="ed-hero__back"
      :placement="LinkPlacement.Back"
      :class="PAGE_BACK"
      @click="$emit('back')"
      >{{ back }}</Link
    >
    <div data-slot="ed-page__head" :class="headClass()">
      <div>
        <h1
          :id="titleId"
          data-slot="ed-page__title"
          :class="cn(PAGE_TITLE, (back || ownTitle) && PAGE_TITLE_SUB, tabTitle && PAGE_TITLE_TAB)"
        >
          {{ title }}
        </h1>
        <p v-if="lead" data-slot="ed-page__lead" :class="PAGE_LEAD">{{ lead }}</p>
      </div>
      <div v-if="$slots.actions" :class="PAGE_ACTIONS"><slot name="actions" /></div>
    </div>
    <slot />
  </component>
</template>
