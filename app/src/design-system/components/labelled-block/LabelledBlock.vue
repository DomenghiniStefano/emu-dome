<script setup lang="ts">
// A block with its title (Kit «LabelledBlock», `section.ed-block`). The title is a heading (`h2`,
// or `level` 3 deeper in a page): it gives the page its structure, while the `section` stays
// unnamed, so a page of settings is not a row of dozens of regions.
//
// - `note`: a line under the title («Tieni premuto L3 e premi un pulsante.»).
// - on the right, at most one of: the `link` slot (a standalone Link to the page that goes deeper,
//   «Tutti gli slot») or `aside` («Valgono per tutti i giochi»); with both, the Link.
// - `hideTitle`: no head, where the context already says what it is; the title stays for the
//   screen reader.
// - Ridisegno 2 · 03: the `actions` slot (`ed-block__actions`): buttons at the head's end («Ordina e
//   filtra», a row's ‹ ›), the head's parts then centred.
// - Ridisegno 2 · 08: `hideTitle` with a `note` or `actions` keeps the head for them, the title
//   for the screen reader only (the game details' «Trucchi»: its sentence on top, no title).
// - Ridisegno 2 · 08: the default slot gets the title's id (`titleId`), for a list inside that the
//   title names (the game details' SlotList, `aria-labelledby`).
import { computed, useId } from 'vue'
import { cn } from '@/design-system/lib/cn'
import {
  BLOCK,
  BLOCK_ACTIONS,
  BLOCK_ASIDE,
  BLOCK_HEAD,
  BLOCK_HEAD_ACTIONS,
  BLOCK_LINK,
  BLOCK_NOTE,
  BLOCK_SR_TITLE,
  BLOCK_TITLE,
  BLOCK_TITLES,
} from './variants'

const props = withDefaults(
  defineProps<{
    title: string
    note?: string
    aside?: string
    level?: 2 | 3
    hideTitle?: boolean
  }>(),
  { level: 2 },
)
const heading = computed(() => `h${props.level}`)
const titleId = useId()
</script>

<template>
  <section data-slot="ed-block" :class="BLOCK">
    <component :is="heading" v-if="hideTitle" :id="titleId" :class="BLOCK_SR_TITLE">{{
      title
    }}</component>
    <div
      v-if="!hideTitle || note || $slots.actions"
      data-slot="ed-block__head"
      :class="cn(BLOCK_HEAD, $slots.actions && BLOCK_HEAD_ACTIONS)"
    >
      <div data-slot="ed-block__titles" :class="BLOCK_TITLES">
        <component
          :is="heading"
          v-if="!hideTitle"
          :id="titleId"
          data-slot="ed-block__title"
          :class="BLOCK_TITLE"
          >{{ title }}</component
        >
        <p v-if="note" data-slot="ed-block__note" :class="BLOCK_NOTE">{{ note }}</p>
      </div>
      <span v-if="$slots.link" :class="BLOCK_LINK"><slot name="link" /></span>
      <p v-else-if="aside" data-slot="ed-block__aside" :class="BLOCK_ASIDE">{{ aside }}</p>
      <div v-if="$slots.actions" data-slot="ed-block__actions" :class="BLOCK_ACTIONS">
        <slot name="actions" />
      </div>
    </div>
    <slot :title-id="titleId" />
  </section>
</template>
