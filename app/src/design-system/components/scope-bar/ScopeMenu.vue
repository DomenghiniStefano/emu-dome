<script setup lang="ts">
// Ridisegno 2 · 03: the ScopeBar's picker on the computer and in TV (`ed-scope__menu`), under its
// voice: the consoles' listbox, or the screen's game picker. Mounted only while open: its own nav
// scope (B and Esc close it, the focus starts on its marked element: the chosen console, the
// screen's search field); a press outside it and its voice closes it too.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useNavScope } from '@/nav'
import { BAR_MENU } from './variants'

defineProps<{ label: string; listbox?: boolean }>()
// `close`'s argument: whether the voice takes the focus back (B / Esc yes; a press outside no,
// the press goes where it was aimed).
const emit = defineEmits<{ close: [focus: boolean] }>()
const root = ref<HTMLElement | null>(null)
useNavScope(root, { back: () => emit('close', true), autofocus: true, escape: true })

function outside(e: PointerEvent) {
  const voice = root.value?.parentElement
  if (e.target instanceof Node && voice && !voice.contains(e.target)) emit('close', false)
}
onMounted(() => document.addEventListener('pointerdown', outside, true))
onBeforeUnmount(() => document.removeEventListener('pointerdown', outside, true))
</script>

<template>
  <div
    ref="root"
    data-slot="ed-scope__menu"
    :role="listbox ? 'listbox' : 'group'"
    :aria-label="label"
    :class="BAR_MENU"
  >
    <slot />
  </div>
</template>
