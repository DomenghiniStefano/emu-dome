<script setup lang="ts">
// The app's passing outcomes (G13, G17, Kit «Snackbar»): the host of the Snackbars, one at a time,
// the others queued, with the Kit's durations (4 s, over the game 3, 8 s with an action, an error
// until closed) and places (desktop: bottom centre past the side bar; phone: over the tab bar, on
// its side right of the column; TV: bottom centre over the keys' bar; over the game: top centre).
// The list is the app's toasts (`composables/useToasts.ts`, the one way in): each toast is handed to
// the host once it is mounted, so one pushed before still shows, with its full time.
import { computed, onMounted, ref, watch } from 'vue'
import { SnackbarHost, SnackbarHostForm } from '@/design-system/components/snackbar'
import { useToasts } from '@/composables/useToasts'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { uiMode } from '@/composables/useUiMode'
import { ShellNav } from '@/lib/phoneLayout'
import { streamerMode } from '@/lib/streamerMode'
import { snackbarOf, visibleToasts } from './toasts'

const props = defineProps<{ inGame?: boolean }>()
const toasts = useToasts()
const layout = useDeviceLayout()

const form = computed(() => {
  if (props.inGame) return SnackbarHostForm.Game
  if (uiMode.tv) return SnackbarHostForm.Tv
  if (!layout.touchDensity.value) return SnackbarHostForm.Desk
  return layout.nav.value === ShellNav.Column ? SnackbarHostForm.PhoneLand : SnackbarHostForm.Phone
})

const host = ref<InstanceType<typeof SnackbarHost> | null>(null)
// Streamer mode: a notice over the game is dropped, never drawn.
function hand() {
  const list = toasts.list.value
  if (!host.value || list.length === 0) return
  const shown = new Set(
    visibleToasts(list, { inGame: !!props.inGame, streamer: streamerMode.value }),
  )
  for (const t of list) {
    if (shown.has(t)) host.value.show(snackbarOf(t))
    toasts.dismiss(t.id)
  }
}
onMounted(hand)
watch(toasts.list, hand)
</script>

<template>
  <SnackbarHost ref="host" :form="form" />
</template>
