<script setup lang="ts">
// The quick menu's panel (Kit «QuickMenu», `ed-qm`), drawn only: a modal `dialog` («Menu rapido»,
// or named by `title`, the game's name without the console, shown as its head). What it does
// (the levels, Esc and B back, Home back to the game, the first focus on the chosen slot) is the
// screen's, in the app's `components/quick-menu/`. Its sections, top down, in the slot:
// QuickMenuSection (with SlotTiles, a Segmented, ToolTiles…), QuickMenuPages, QuickMenuFoot; on the
// phone's levels QuickMenuLevel first. The Medium buttons in it take the veil over the game
// (`Surface.Overlay`): the one High is «Riprendi il gioco».
import type { HTMLAttributes } from 'vue'
import { useId } from 'vue'
import { useDsTexts } from '@/design-system/lib/texts'
import { Surface } from '@/design-system/lib/surface'
import { cn } from '@/design-system/lib/cn'
import { QM_HEAD, QM_TITLE, QuickMenuForm, quickMenuVariants } from './variants'

const props = withDefaults(
  defineProps<{ form?: QuickMenuForm; title?: string; class?: HTMLAttributes['class'] }>(),
  { form: QuickMenuForm.Panel },
)
const texts = useDsTexts()
const titleId = useId()
</script>

<template>
  <div
    role="dialog"
    aria-modal="true"
    data-slot="ed-qm"
    :data-qm="form"
    :data-surface="Surface.Overlay"
    :aria-label="title ? undefined : texts.padMenu"
    :aria-labelledby="title ? titleId : undefined"
    :class="cn(quickMenuVariants({ form }), props.class)"
  >
    <div v-if="title" data-slot="ed-dialog__head" :class="QM_HEAD">
      <h2 :id="titleId" data-slot="ed-dialog__title" :class="QM_TITLE">{{ title }}</h2>
    </div>
    <slot />
  </div>
</template>
