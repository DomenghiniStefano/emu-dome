<script setup lang="ts">
// A blocking dialog of the game flow (G02, E04, E11, E12, the resume question), on the Dialog
// primitive: glass panel over the scrim, its own nav scope while shown (the `data-nav-initial`
// action takes the focus; B is `back`). Board rule: one action in accent at most, the safe exit
// always there. The parent shows it with `v-if`; it is open while mounted.
//
// A click on the scrim does nothing. In the game flow Escape does nothing either: B (or the safe
// exit's button) is the way out, and Escape keeps its meaning in App.vue (the quick menu in game).
// A dialog outside the game (Saves) sets `escapeCloses`: Escape is its safe exit, like B.
//
// Three actions or more take `footer` DialogFooterLayout.Stack: one column on the phone, the main
// action on top (#195). `icon`: a Lucide icon before the title, in the title's tone.
import type { Component } from 'vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogFooterLayout,
  DialogTitle,
  DialogTone,
} from '@/design-system-legacy/components/dialog'

const props = withDefaults(
  defineProps<{
    title: string
    tone?: DialogTone
    escapeCloses?: boolean
    footer?: DialogFooterLayout
    icon?: Component | null
  }>(),
  { tone: DialogTone.Default, escapeCloses: false, footer: DialogFooterLayout.Row, icon: null },
)
const emit = defineEmits<{ back: [] }>()

const keepOpen = (e: Event) => e.preventDefault()
const onEscape = (e: Event) => (props.escapeCloses ? undefined : keepOpen(e))
</script>

<template>
  <Dialog :open="true" @update:open="open => open || emit('back')">
    <DialogContent alert @escape-key-down="onEscape" @interact-outside="keepOpen">
      <DialogTitle :tone="tone" :class="icon ? 'flex items-center gap-legacy-8' : undefined">
        <component :is="icon" v-if="icon" class="flex-none" :size="20" aria-hidden="true" />
        {{ title }}
      </DialogTitle>
      <DialogDescription as="div" class="flex flex-col gap-legacy-6">
        <slot />
      </DialogDescription>
      <DialogFooter :layout="footer"><slot name="actions" /></DialogFooter>
    </DialogContent>
  </Dialog>
</template>
