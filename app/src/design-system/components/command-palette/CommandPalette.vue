<script setup lang="ts">
// The search everywhere (Kit «CommandPalette»), open over any screen outside the game: Ctrl K or
// the top bar's search on the desktop, the lens on the phone, Y in TV (the caller opens it). On
// Reka's Dialog (portal, focus trapped inside and given back, the page behind inert), named
// «Cerca»; the panel is CommandPalettePanel. Esc, B, a press on the veil and the phone's arrow
// close it (`open` false); a result opens through `open-item`, and the caller closes it.
// Replaces the old Palette forms of Dialog and of the field.
import { useTemplateRef } from 'vue'
import { DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui'
import { useDsTexts } from '@/design-system/lib/texts'
import type { PaletteItem } from './commandPalette'
import CommandPalettePanel from './CommandPalettePanel.vue'
import { PALETTE_OVERLAY, PALETTE_SR } from './variants'

defineProps<{ items: readonly PaletteItem[]; keys?: { confirm: string; back: string } }>()
const open = defineModel<boolean>('open', { required: true })
const query = defineModel<string>('query', { default: '' })
const emit = defineEmits<{ openItem: [item: PaletteItem] }>()
defineSlots<{
  lead?: (p: { item: PaletteItem }) => unknown
  // Ridisegno 27: TV's confirm / back keys of the connected controller (CommandPalettePanel).
  'confirm-key'?: () => unknown
  'back-key'?: () => unknown
  /** Ridisegno 2 · 02: the empty state's illustration (CommandPalettePanel). */
  empty?: () => unknown
}>()

const texts = useDsTexts()
// The field is described by nothing beyond its name.
const NO_DESCRIPTION = { 'aria-describedby': undefined }

function close() {
  open.value = false
}
function outside(e: Event) {
  e.preventDefault()
  close()
}
// Esc on a keyboard is the controller's B: in TV with the system's keyboard up it puts the
// keyboard away first (the panel's `back`, one rule for both).
const panel = useTemplateRef<InstanceType<typeof CommandPalettePanel>>('panel')
function escape(e: Event) {
  e.preventDefault()
  if (panel.value) panel.value.back()
  else close()
}
// The field takes the focus at opening (Reka would pick the first focusable: the phone's arrow).
function onOpen(e: Event) {
  e.preventDefault()
  ;(e.target as HTMLElement | null)?.querySelector<HTMLElement>('input')?.focus()
}
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay data-slot="ed-scrim" :class="PALETTE_OVERLAY">
        <DialogContent
          as-child
          aria-modal="true"
          v-bind="NO_DESCRIPTION"
          @open-auto-focus="onOpen"
          @escape-key-down="escape"
          @interact-outside="outside"
        >
          <CommandPalettePanel
            ref="panel"
            v-model:query="query"
            :items
            :keys
            @open="emit('openItem', $event)"
            @close="close"
          >
            <template #title
              ><DialogTitle :class="PALETTE_SR">{{ texts.paletteLabel }}</DialogTitle></template
            >
            <template v-if="$slots.lead" #lead="{ item }"
              ><slot name="lead" :item="item"
            /></template>
            <template v-if="$slots['confirm-key']" #confirm-key
              ><slot name="confirm-key"
            /></template>
            <template v-if="$slots['back-key']" #back-key><slot name="back-key" /></template>
            <template v-if="$slots.empty" #empty><slot name="empty" /></template>
          </CommandPalettePanel>
        </DialogContent>
      </DialogOverlay>
    </DialogPortal>
  </DialogRoot>
</template>
