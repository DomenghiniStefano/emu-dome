<script setup lang="ts">
// The app's passing outcomes (G13, G17, Kit «Snackbar»): the host of the Snackbars, one at a time,
// the others queued, with the Kit's durations (4 s, over the game 3, 8 s with an action or an
// error, an error with its retry until closed) and places (desktop: bottom centre past the side
// bar; phone: over the tab bar, on its side right of the column; TV: bottom centre over the keys'
// bar; over the game: top centre).
// The list is the app's toasts (`composables/useToasts.ts`, the one way in): each toast is handed to
// the host once it is mounted, so one pushed before still shows, with its full time.
// Rule 7: a toast about a game (`game`) is dropped, shown or waiting, when that game closes or
// another opens, and its action runs only while its game is the one open.
import { computed, onMounted, ref, toRaw, watch } from 'vue'
import {
  SnackbarHost,
  SnackbarHostForm,
  SnackbarTone,
  type SnackbarItem,
} from '@/design-system/components/snackbar'
import { useToasts } from '@/composables/useToasts'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { uiMode } from '@/composables/useUiMode'
import { ShellNav } from '@/lib/phoneLayout'
import { streamerMode } from '@/lib/streamerMode'
import { snackbarOf, stillCurrent, visibleToasts } from './toasts'
import { TOAST_LIFTED, toastLift } from './toastLift'

/** `game`: the open game's id, null with none. */
const props = defineProps<{ game: string | null }>()
const toasts = useToasts()
const layout = useDeviceLayout()

const form = computed(() => {
  if (props.game !== null) return SnackbarHostForm.Game
  if (uiMode.tv) return SnackbarHostForm.Tv
  if (!layout.touchDensity.value) return SnackbarHostForm.Desk
  return layout.nav.value === ShellNav.Column ? SnackbarHostForm.PhoneLand : SnackbarHostForm.Phone
})

// The push bars live in the shell only (never over the game): the Game place never rises.
const lifted = computed(() => toastLift.value > 0 && form.value !== SnackbarHostForm.Game)

const host = ref<InstanceType<typeof SnackbarHost> | null>(null)
/** The game each game's Snackbar is about. */
const about = new WeakMap<SnackbarItem, string>()
// Streamer mode: a notice over the game is dropped, never drawn; so is one about a game gone.
function hand() {
  const list = toasts.list.value
  if (!host.value || list.length === 0) return
  const shown = new Set(
    visibleToasts(list, { inGame: props.game !== null, streamer: streamerMode.value }),
  )
  for (const t of list) {
    if (shown.has(t) && stillCurrent(t, props.game)) {
      const item = snackbarOf(t, () => props.game)
      if (t.game !== undefined) about.set(item, t.game)
      host.value.show(item)
    } else t.gone?.()
    toasts.dismiss(t.id)
  }
}
onMounted(hand)
watch(toasts.list, hand)
watch(toasts.withdrawn, w =>
  host.value?.withdraw(item => item.tone === SnackbarTone.Error && item.text === w?.text),
)
watch(
  () => props.game,
  // The host keeps its items in a ref: compare the raw objects.
  open =>
    host.value?.withdraw(item => {
      const game = about.get(toRaw(item))
      return game !== undefined && game !== open
    }),
)
</script>

<template>
  <!-- Ridisegno 17: above the Drive push bars, when they show (toastLift.ts). -->
  <SnackbarHost
    ref="host"
    :form="form"
    :class="lifted ? TOAST_LIFTED : undefined"
    :style="lifted ? { '--toast-lift': `${toastLift}px` } : undefined"
  />
</template>
