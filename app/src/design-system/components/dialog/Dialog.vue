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
// item); else the High; else the body's first control (a Popover's switches, never its
// «Ripristina» first); else the first available action; never one that loses something beside a
// safe one: then the panel itself (named by its title). When every action loses, the first one.
//
// Ridisegno 17: `overGame`, a Dialog over the game: Esc opens the quick menu there, and a stray
// press on the scrim never chooses, so neither closes the Dialog (B and the × still do).
import { computed, inject, onBeforeUnmount, ref, watch } from 'vue'
import { DialogContent, DialogOverlay, DialogPortal, DialogRoot } from 'reka-ui'
import type { NoteTone } from '@/design-system/components/field'
import { FOCUSABLE, INITIAL_FOCUS, OVER_POPOVER, onSide } from '@/design-system/components/overlay'
import type { DialogAction } from './dialog'
import { InitialFocus } from './dialog'
import DialogPanel from './DialogPanel.vue'
import { cn } from '@/design-system/lib/cn'
import { DialogForm, DialogMotion, DialogSize, DialogTone, dialogOverlayVariants } from './variants'

const props = withDefaults(
  defineProps<{
    title: string
    text?: string
    meta?: string
    tone?: DialogTone
    /** The tone's icon (Warning, Danger); false for a confirmation that destroys. */
    icon?: boolean
    size?: DialogSize
    locked?: boolean
    actions?: readonly DialogAction[]
    stack?: boolean
    note?: string
    noteTone?: NoteTone
    overGame?: boolean
    /** Ridisegno 2 · 02: basic, full-screen or the plain window / sheet (DialogPanel). */
    form?: DialogForm
    /** Ridisegno 2 · 02: the phone's sheet has a handle and is dragged (DialogPanel). */
    drag?: boolean
  }>(),
  { tone: DialogTone.Neutral, icon: true, size: DialogSize.Normal, form: DialogForm.Sheet },
)
const open = defineModel<boolean>('open', { required: true })
/** `closed`: gone and the focus given back (what a Menu waits for before an item's Dialog). */
const emit = defineEmits<{ exit: []; closed: [] }>()

// On the phone on its side every Dialog is the landscape window (Kit bundle.css «Foglio del
// telefono in orizzontale (C3, D9, SPEC §4.3): Dialog da 480 centrato, raggio 28, senza maniglia,
// azioni in riga»), whatever its size: a sheet there left the body ~118 px (#461). While it is
// open it follows the phone turning: the sheet upright, the window on its side.
const sideways = ref(false)
let turning: MediaQueryList | null = null
const follow = () => (sideways.value = onSide(document.body))
function listen(on: boolean) {
  turning?.removeEventListener('change', follow)
  turning = on ? window.matchMedia('(orientation: landscape)') : null
  turning?.addEventListener('change', follow)
}
watch(
  open,
  now => {
    if (now) follow()
    listen(now)
  },
  { flush: 'sync', immediate: true },
)
onBeforeUnmount(() => listen(false))
// Only the plain sheet turns into the window: the basic Dialog is centred anyway, the full-screen
// one fills the screen either way.
const shown = computed(() =>
  sideways.value && props.form === DialogForm.Sheet ? DialogSize.Landscape : props.size,
)
// The basic Dialog always blocks for an answer (`alertdialog`, DS.md §4), as a Warning or Danger.
const role = computed(() =>
  props.tone === DialogTone.Neutral && props.form !== DialogForm.Basic ? 'dialog' : 'alertdialog',
)
// The scrim's entry and exit (bare, DialogMotion): Reka waits for the exit before removing it.
const scrimMotion = computed(() => (open.value ? DialogMotion.EnterScrim : DialogMotion.ExitScrim))

function exit() {
  // Closing (its exit is playing): its way out was taken already.
  if (props.locked || !open.value) return
  emit('exit')
  open.value = false
}
// Esc and a press outside: the way out, except over the game.
function outside(e: Event) {
  e.preventDefault()
  if (!props.overGame) exit()
}
// A Snackbar (or the push bars) lies over the scrim: a press on it is not a press on the scrim.
function pressOutside(e: CustomEvent<{ originalEvent: Event }>) {
  const at = e.detail.originalEvent.target
  if (at instanceof Element && at.closest('[data-slot^="ed-snackbar"]')) e.preventDefault()
  else outside(e)
}

// With no text the body describes it (DialogPanel gives it the text's id); with neither, Reka's
// `aria-describedby` would name nothing: taken off.
const NO_DESCRIPTION = { 'aria-describedby': undefined }
// Opened from inside a Popover's panel: the panel stays open under it (Popover's `outside`).
const overPopover = inject(OVER_POPOVER, undefined)

const panel = ref<{ $el: HTMLElement } | null>(null)
let before: HTMLElement | null = null

function onOpen(e: Event) {
  before = document.activeElement instanceof HTMLElement ? document.activeElement : null
  const el = panel.value?.$el
  const at = (sel: string) => el?.querySelector<HTMLElement>(sel)
  const target =
    at(`[data-dialog-initial="${InitialFocus.Safe}"]`) ??
    at(INITIAL_FOCUS) ??
    at(`[data-dialog-initial="${InitialFocus.High}"]`) ??
    at(`[data-slot="ed-dialog__body"] :is(${FOCUSABLE})`) ??
    at('[data-dialog-initial]') ??
    el
  e.preventDefault()
  target?.focus()
}
// The element focused at opening gets the focus back (Reka's own return can lose it to <body>
// when the trigger is a component, measured on the old Dialog); then `closed`.
function onClose(e: Event) {
  const target = before
  before = null
  if (target?.isConnected) {
    e.preventDefault()
    target.focus()
  }
  emit('closed')
}
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay
        data-slot="ed-scrim"
        :class="cn(dialogOverlayVariants({ size: shown, form }), scrimMotion)"
      >
        <DialogContent
          as-child
          :role
          aria-modal="true"
          :data-over-popover="overPopover"
          v-bind="text || $slots.default || $slots.texts ? {} : NO_DESCRIPTION"
          @open-auto-focus="onOpen"
          @close-auto-focus="onClose"
          @escape-key-down="outside"
          @interact-outside="pressOutside"
        >
          <DialogPanel
            ref="panel"
            :title
            :text
            :meta
            :tone
            :icon
            :size="shown"
            :locked
            :actions
            :stack
            :note
            :note-tone="noteTone"
            :form
            :drag
            @exit="exit"
          >
            <template v-if="$slots.thumb" #thumb><slot name="thumb" /></template>
            <template v-if="$slots.texts" #texts><slot name="texts" /></template>
            <template v-if="$slots.default" #default><slot /></template>
          </DialogPanel>
        </DialogContent>
      </DialogOverlay>
    </DialogPortal>
  </DialogRoot>
</template>
