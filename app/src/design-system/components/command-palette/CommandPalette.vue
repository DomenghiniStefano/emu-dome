<script setup lang="ts">
// The search everywhere (Kit «CommandPalette»), open over any screen outside the game: Ctrl K or
// the top bar's search on the desktop, the lens on the phone, Y in TV (the caller opens it). On
// Reka's Dialog (portal, focus trapped inside and given back, the page behind inert), named
// «Cerca»; the panel is CommandPalettePanel. Esc, B, a press on the veil and the phone's arrow
// close it (`open` false); a result opens through `open-item`, and the caller closes it.
// Replaces the old Palette forms of Dialog and of the field.
import { DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui'
import { useDsTexts } from '@/design-system/lib/texts'
import type { PaletteItem } from './commandPalette'
import CommandPalettePanel from './CommandPalettePanel.vue'
import { PALETTE_OVERLAY, PALETTE_SR } from './variants'

defineProps<{ items: readonly PaletteItem[]; keys?: { confirm: string; back: string } }>()
const open = defineModel<boolean>('open', { required: true })
const query = defineModel<string>('query', { default: '' })
const emit = defineEmits<{ openItem: [item: PaletteItem] }>()
defineSlots<{ lead?: (p: { item: PaletteItem }) => unknown }>()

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
          @escape-key-down="outside"
          @interact-outside="outside"
        >
          <CommandPalettePanel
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
          </CommandPalettePanel>
        </DialogContent>
      </DialogOverlay>
    </DialogPortal>
  </DialogRoot>
</template>
