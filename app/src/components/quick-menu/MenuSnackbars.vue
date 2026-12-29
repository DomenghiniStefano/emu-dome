<script setup lang="ts">
// The quick menu's outcomes (package DS.md «QuickMenu», «Esiti»): the Snackbars of what is done in
// the menu («Salvato nello slot 2 · Annulla», «CRT applicato a questo gioco · Annulla»), over the
// menu's edge in the game's room (`over`, QuickMenu.vue teleports it there); on the grown sheet
// inside the menu, 8 over its base (`ed-snackbar-host--base`). X runs «Annulla» from either. In TV there is no button: X runs it (the screen calls `act()`),
// and the words say the key. The menu's own toasts list feeds it (QuickMenu.vue provides it to
// its pages); a toast with the key of the one shown takes its place (toasts.ts `key`). When the
// menu closes, what is still shown or waiting moves to the app's toasts, over the game.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { backendKey, useI18n } from '@/i18n/typed'
import {
  SnackbarHost,
  SnackbarHostForm,
  type SnackbarItem,
} from '@/design-system/components/snackbar'
import type { Toasts } from '@/composables/useToasts'
import { ToastKind, snackbarOf, type Toast } from '@/components/toasts/toasts'
import { uiMode } from '@/composables/useUiMode'
import { actionPos, padWordsKey } from '@/lib/padGlyphs'

const props = defineProps<{
  /** The menu's own toasts. */
  toasts: Toasts
  /** The app's toasts: what is left when the menu closes goes there. */
  app: Toasts
  /** The open game's id: an action runs only while it is open. */
  game: string
  /** TV: the action is X, not a button. */
  tv: boolean
  /** Drawn outside the panel, over its edge. */
  over?: boolean
}>()

const { t } = useI18n()
const host = ref<InstanceType<typeof SnackbarHost> | null>(null)

/** The toasts shown or waiting, by their Snackbar. */
const alive = new Map<SnackbarItem, Toast>()
/** The newest toast of each key: one it replaced keeps its `gone` when both share it (the same
 * source updating its line, ScreensGamePage's undo kept from the first change). */
const newest = new Map<string, Toast>()
let leaving = false

/** TV: «… · Annulla con X», the key in the connected controller's words. */
function keyNote(toast: Toast): string | undefined {
  if (!props.tv || !toast.action) return toast.note
  const key = t(
    backendKey(padWordsKey(uiMode.pad?.family ?? null, actionPos('more', uiMode.confirm))),
  )
  const words = t('qm.undoTvNote', { key })
  return toast.note ? `${toast.note} · ${words}` : words
}

function hand() {
  const list = props.toasts.list.value
  if (!host.value || list.length === 0) return
  for (const toast of list) {
    const item = snackbarOf({ ...toast, note: keyNote(toast) }, () => props.game)
    if (toast.key !== undefined) newest.set(toast.key, toast)
    item.gone = () => {
      alive.delete(item)
      if (leaving) return
      const next = toast.key === undefined ? undefined : newest.get(toast.key)
      if (next && next !== toast && next.gone === toast.gone) return
      toast.gone?.()
    }
    alive.set(item, toast)
    host.value.show(item)
    props.toasts.dismiss(toast.id)
  }
}
onMounted(hand)
watch(props.toasts.list, hand)

// The menu closes: what is left goes over the game, in its order, with its own `gone`.
onBeforeUnmount(() => {
  leaving = true
  for (const toast of alive.values()) {
    if (toast.kind === ToastKind.Error) props.app.fail(toast.text)
    else
      props.app.notify(toast.text, {
        key: toast.key,
        note: toast.note,
        action: toast.action,
        game: toast.game,
        gone: toast.gone,
      })
  }
  alive.clear()
})

defineExpose({
  /** X in TV: runs the action of the one shown; false with none. */
  act: () => host.value?.act() ?? false,
  /** Whether the one shown has an action (the keys' bar shows X «Annulla»). */
  acting: () => host.value?.acting ?? false,
})
</script>

<template>
  <SnackbarHost
    ref="host"
    :form="over ? SnackbarHostForm.QuickMenuOver : SnackbarHostForm.QuickMenu"
    :key-action="tv"
  />
</template>
