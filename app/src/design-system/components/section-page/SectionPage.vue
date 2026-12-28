<script setup lang="ts">
// A section's page (Kit «SectionPage», `main.ed-page`): its title (`h1`, the page's name through
// `aria-labelledby`), an optional lead under it, the page's actions on the right (the `actions`
// slot: a search field, a button), then its LabelledBlocks in the default slot. It scrolls by
// itself inside the AppShell; `grow` inside something that already scrolls.
//
// On the phone the title is in the AppShell's top bar, so the page does not show its own. In TV,
// at a section's root (`tabTitle`), the tab is the title: the `h1` is there for the screen reader.
//
// Ridisegno 2 · 05: a page reached from another page (Impostazioni › Spazio) is an inner page
// (package DS.md §4 «AppShell»): `back` draws its head as the AppBar (`ed-appbar`: the round way
// back «Indietro», `back` emitted, the title on its row, the actions at the end; no way back in TV,
// where B goes back). Inside an AppShell the page tells it (innerPage.ts), and on the phone the
// shell's own bar is that AppBar, so the page hides its own. `as`: its element, `div` inside a page
// that is already the `main`.
import type { HTMLAttributes } from 'vue'
import { useId, useSlots } from 'vue'
import { cn } from '@/design-system/lib/cn'
import { AppBar, useInnerPage } from '@/design-system/components/app-shell'
import {
  PAGE_ACTIONS,
  PAGE_APPBAR,
  PAGE_APPBAR_SHELL,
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
    /** An inner page: its head is the AppBar with the way back. */
    back?: boolean
    /** Ridisegno 24: its own title on the phone too, with no way back (a search's results,
     * r11 «Ricerca nelle impostazioni» -p: «Risultati per «…»» under the field). */
    ownTitle?: boolean
    as?: string
    class?: HTMLAttributes['class']
  }>(),
  { width: SectionPageWidth.Full, as: 'main' },
)
const emit = defineEmits<{ back: [] }>()
const slots = useSlots()
const titleId = useId()
const inShell = useInnerPage(() =>
  props.back ? { title: props.title, back: () => emit('back') } : null,
)
// Ridisegno 23: read at every render, not cached: `useSlots()` is not reactive, so a computed kept
// the head of the first render when a screen gives `actions` only in some layouts (the Cloud's
// account line: in the head on the desktop, a row of the page on the phone).
const headClass = () => {
  const titleOnly = !props.lead && !slots.actions
  return cn(
    PAGE_HEAD,
    titleOnly && !props.ownTitle && PAGE_HEAD_TITLE_ONLY,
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
    <!-- In a shell, on the phone the shell's bar is this AppBar: the page keeps only its lead. -->
    <div
      v-if="back"
      data-slot="ed-page__head"
      :class="cn(PAGE_APPBAR, inShell && !lead && PAGE_APPBAR_SHELL)"
    >
      <AppBar
        :title
        :title-id="titleId"
        back
        :class="cn(inShell && PAGE_APPBAR_SHELL)"
        @back="emit('back')"
      >
        <template v-if="$slots.actions" #default><slot name="actions" /></template>
      </AppBar>
      <p v-if="lead" data-slot="ed-page__lead" :class="PAGE_LEAD">{{ lead }}</p>
    </div>
    <div v-else data-slot="ed-page__head" :class="headClass()">
      <div>
        <h1
          :id="titleId"
          data-slot="ed-page__title"
          :class="cn(PAGE_TITLE, ownTitle && PAGE_TITLE_SUB, tabTitle && PAGE_TITLE_TAB)"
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
