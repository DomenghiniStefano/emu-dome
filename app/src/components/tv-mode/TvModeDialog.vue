<script setup lang="ts">
// The TV question (#30, r14 «Modalità TV, entrata e uscita»): one Dialog for both moments.
// - `connect`: a controller connected at Automatica outside TV: «Passare alla modalità TV?»;
// - `disconnect`: the last controller left TV mode at Automatica: «Tornare alla modalità
//   desktop?», in place of the shell's «controller disconnected» Snackbar (never both); it goes
//   away by itself when a controller connects again (useUiMode), and TV stays. Its actions one
//   under the other (`stack`), as drawn.
// The High is the main action and takes the first focus; the Medium, B, Esc and the × keep things
// as they are. «Non chiederlo più» saves the answer as `general.ui` (useUiMode `answerTvAsk`).
// In TV the shell's keys' bar says A and B over the veil (shell/tvHints `tvAskHints`).
// In game the game pauses while it shows, and the controller drives the dialog (the interface
// has the input, as with the quick menu); both are given back when it closes.
import { computed, onBeforeUnmount, onMounted, ref, type Component } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Monitor, Tv } from '@lucide/vue'
import { ButtonEmphasis } from '@/design-system/components/button'
import { Checkbox } from '@/design-system/components/checkbox'
import { Dialog, type DialogAction } from '@/design-system/components/dialog'
import { answerTvAsk } from '@/composables/useUiMode'
import { emu } from '@/emu'
import { report } from '@/lib/errors'
import type { TvAsk, UiLayout } from '@/lib/uiMode'

const props = defineProps<{
  ask: TvAsk
  /** A game is open: it pauses while the dialog shows. */
  inGame: boolean
  /** The quick menu is open (the game is already paused, the interface has the input). */
  menuOpen: boolean
}>()
const { t } = useI18n()

const open = ref(true)
const remember = ref(false)
/** The main action's layout: TV on connect, the desktop on disconnect. */
const main: UiLayout = props.ask === 'connect' ? 'tv' : 'desktop'
const other: UiLayout = props.ask === 'connect' ? 'desktop' : 'tv'
const answer = (layout: UiLayout) => answerTvAsk(layout, remember.value)
/** Each answer's icon: the layout it leads to. */
const LAYOUT_ICON: Record<UiLayout, Component> = { tv: Tv, desktop: Monitor }
const actions = computed<DialogAction[]>(() => [
  {
    label: t(`tv.ask.${props.ask}.other`),
    icon: LAYOUT_ICON[other],
    emphasis: ButtonEmphasis.Medium,
    run: () => answer(other),
  },
  {
    label: t(`tv.ask.${props.ask}.main`),
    icon: LAYOUT_ICON[main],
    emphasis: ButtonEmphasis.High,
    run: () => answer(main),
  },
])

// In game Escape is the quick menu's key (App.vue): it neither answers the question nor opens the
// menu under it while it shows; B stays the way out. Caught on the window before the dialog's own
// listener (Reka's, on the document) and the game's keys (on the window, bubbling).
function swallowEscape(e: KeyboardEvent) {
  if (e.key !== 'Escape') return
  e.preventDefault()
  e.stopImmediatePropagation()
}

// In game: hold the game and give the controller to the interface while the question shows.
let held = false
onMounted(() => {
  if (props.inGame) window.addEventListener('keydown', swallowEscape, { capture: true })
  if (!props.inGame || props.menuOpen) return
  held = true
  report(emu.setMenuOpen(true))
  report(emu.setPaused(true))
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', swallowEscape, { capture: true })
  if (!held) return
  report(emu.setMenuOpen(false))
  report(emu.setPaused(false))
})
</script>

<template>
  <Dialog
    v-model:open="open"
    :title="t(`tv.ask.${ask}.title`)"
    :text="t(`tv.ask.${ask}.text`)"
    :actions="actions"
    :stack="ask === 'disconnect'"
    @exit="answer(other)"
  >
    <Checkbox v-model="remember" :hint="t('tv.ask.where')">{{ t('tv.ask.remember') }}</Checkbox>
  </Dialog>
</template>
