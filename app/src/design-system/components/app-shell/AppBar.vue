<script setup lang="ts">
// The bar of an inner page outside the shell's own bar (package DS.md §4 «AppShell», `ed-appbar`):
// a desktop page with no column, a quick-menu level. One row: the way back (`back`, emitted), the
// title on the same row cut with dots, the page's actions at the end (the default slot). On the
// phone the shell's own bar takes this look (AppShell `back`).
import { APPBAR, APPBAR_ACTIONS, APPBAR_TITLE } from './variants'
import AppBarBack from './AppBarBack.vue'

defineProps<{
  title: string
  /** Draws the way back, which emits `back`. */
  back?: boolean
  /** The title's heading level (an inner page's is its `h1`). */
  level?: 1 | 2 | 3
  /** The title's id, for the page it names (`aria-labelledby`). */
  titleId?: string
}>()
const emit = defineEmits<{ back: [] }>()
</script>

<template>
  <div data-slot="ed-appbar" :class="APPBAR">
    <AppBarBack v-if="back" @back="emit('back')" />
    <component
      :is="`h${level ?? 1}`"
      :id="titleId"
      data-slot="ed-appbar__title"
      :class="APPBAR_TITLE"
      >{{ title }}</component
    >
    <div v-if="$slots.default" data-slot="ed-appbar__actions" :class="APPBAR_ACTIONS">
      <slot />
    </div>
  </div>
</template>
