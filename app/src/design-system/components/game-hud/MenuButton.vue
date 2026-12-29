<script setup lang="ts">
// The quick menu's button over the game (Ridisegno 2 · 10, `ed-menu-btn`, frames a05-013, a05-200):
// on the computer «Menu rapido Esc» (menu icon), a button that opens the menu as Esc does (`open`), always
// in the same place, near where the side panel opens. In TV (`tv`) not a button, the controller
// being the game's: a label, the Home key's glyph in the `key` slot then «Menu rapido». None on
// the phone: the touch controls have their menu icon.
import { Menu } from '@lucide/vue'
import { Kbd } from '@/design-system/components/kbd'
import { useDsTexts } from '@/design-system/lib/texts'
import { cn } from '@/design-system/lib/cn'
import { menuButtonVariants } from './variants'

/** `shortcut`: the key's words after the name («Esc», the app's text). */
defineProps<{ tv?: boolean; shortcut?: string }>()
const emit = defineEmits<{ open: [] }>()
const texts = useDsTexts()
</script>

<template>
  <div
    v-if="tv"
    data-slot="ed-menu-btn"
    aria-hidden="true"
    :class="cn(menuButtonVariants({ tv: true }))"
  >
    <slot name="key" /><span>{{ texts.padMenu }}</span>
  </div>
  <button
    v-else
    type="button"
    data-slot="ed-menu-btn"
    :aria-label="texts.qmOpen"
    aria-keyshortcuts="Escape"
    :class="cn(menuButtonVariants({ tv: false }))"
    @click="emit('open')"
  >
    <Menu aria-hidden="true" /><span>{{ texts.padMenu }}</span
    ><Kbd v-if="shortcut">{{ shortcut }}</Kbd>
  </button>
</template>
