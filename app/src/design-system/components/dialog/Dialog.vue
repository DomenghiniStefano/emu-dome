<script setup lang="ts">
// A Dialog (Kit «Dialog»): a decision or a problem that blocks, on Reka's Dialog (portal, focus
// trapped inside and given back on closing, the page behind inert). The panel is DialogPanel, its
// look by the density around it: a window, the phone's sheet from the bottom, the TV panel.
//
// Closing: Esc, B (DialogPanel's nav scope), the ×, a press on the scrim and the sheet dragged
// away by its handle are all the dialog's safe exit: `exit`, then it closes. `locked` (no safe
// exit: an unreadable save with backups to choose from, a save that failed on closing): none of
// them closes it; only its actions do, which close it themselves (`open`).
//
// The first focus (Kit «Focus»): beside an action that loses something, the safe one; else the
// chosen value of a choice in the body (or its `data-nav-initial` element, or a Menu's first
// item); else the High; if it is unavailable, the first available action.
import { ref } from 'vue'
import { DialogContent, DialogOverlay, DialogPortal, DialogRoot } from 'reka-ui'
import type { NoteTone } from '@/design-system/components/field'
import { INITIAL_FOCUS } from '@/design-system/components/overlay'
import type { DialogAction } from './dialog'
import { InitialFocus } from './dialog'
import DialogPanel from './DialogPanel.vue'
import { DialogSize, DialogTone, dialogOverlayVariants } from './variants'

const props = withDefaults(
  defineProps<{
    title: string
    text?: string
    meta?: string
    tone?: DialogTone
    size?: DialogSize
    locked?: boolean
    actions?: readonly DialogAction[]
    stack?: boolean
    note?: string
    noteTone?: NoteTone
  }>(),
  { tone: DialogTone.Neutral, size: DialogSize.Normal },
)
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ exit: [] }>()

function exit() {
  if (props.locked) return
  emit('exit')
  open.value = false
}
function outside(e: Event) {
  e.preventDefault()
  exit()
}

// With no text, Reka's `aria-describedby` would name nothing: taken off.
const NO_DESCRIPTION = { 'aria-describedby': undefined }

const panel = ref<{ $el: HTMLElement } | null>(null)
let before: HTMLElement | null = null

function onOpen(e: Event) {
  before = document.activeElement instanceof HTMLElement ? document.activeElement : null
  const el = panel.value?.$el
  const target =
    el?.querySelector<HTMLElement>(`[data-dialog-initial="${InitialFocus.Safe}"]`) ??
    el?.querySelector<HTMLElement>(INITIAL_FOCUS) ??
    el?.querySelector<HTMLElement>('[data-dialog-initial]')
  if (!target) return
  e.preventDefault()
  target.focus()
}
// The element focused at opening gets the focus back (Reka's own return can lose it to <body>
// when the trigger is a component, measured on the old Dialog).
function onClose(e: Event) {
  const target = before
  before = null
  if (!target?.isConnected) return
  e.preventDefault()
  target.focus()
}
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay data-slot="ed-scrim" :class="dialogOverlayVariants({ size })">
        <DialogContent
          as-child
          :role="
            tone === DialogTone.Warning || tone === DialogTone.Error ? 'alertdialog' : 'dialog'
          "
          aria-modal="true"
          v-bind="text ? {} : NO_DESCRIPTION"
          @open-auto-focus="onOpen"
          @close-auto-focus="onClose"
          @escape-key-down="outside"
          @interact-outside="outside"
        >
          <DialogPanel
            ref="panel"
            :title
            :text
            :meta
            :tone
            :size
            :locked
            :actions
            :stack
            :note
            :note-tone="noteTone"
            @exit="exit"
          >
            <template v-if="$slots.thumb" #thumb><slot name="thumb" /></template>
            <template v-if="$slots.default" #default><slot /></template>
          </DialogPanel>
        </DialogContent>
      </DialogOverlay>
    </DialogPortal>
  </DialogRoot>
</template>
