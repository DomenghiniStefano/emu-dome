<script setup lang="ts">
// In game there is no interface, except what the design system's GameHud draws over the game's
// picture (frames r05-g06-indicatori-in-gioco, r05-g06-suggerimento-del-menu-rapido,
// r05-e12-il-gioco-non-va-a-velocita-piena): Badges at the top left of the game's rectangle (not
// the window's, useGameRect) and the quick menu's hint at the top centre. The speed alone never
// goes over the picture: it sits in the band left free beside, above or below the game
// (speedPlace.ts; with the touch controls on screen only above the game, under the camera), and
// with no room it is only announced (the quick menu shows it).
// - the speed when it is not 1× (the one the game reaches when it stays well under it, #256),
//   «In pausa» (L3 + A, menu closed), «Riavvolgimento» while rewind plays back (not in the
//   design: kept), E12's «41 FPS su 60» while the game is not at full speed, the FPS (L3 + Y, F10);
// - G06: «Esc o Home per il menu rapido» the first few games, 4 s (gameFlow.ts `flow.hint`),
//   naming only the keys there are (quickMenuHint.ts); not while the quick menu is open;
// - E12: «Il gioco non va a velocità piena» as a Snackbar when it starts (a change, never at mount),
//   with «Applica «Prestazioni massime»»; the indicator goes when the game is back at speed.
import { computed, onBeforeUnmount, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import type { Speed, Stats, VideoMode } from '@/emu'
import PresetConfirmDialog from '@/components/settings/PresetConfirmDialog.vue'
import { presetName } from '@/components/settings/presetChanges'
import { speedLabel } from '@/i18n/labels'
import { uiZoom } from '@/lib/appearance'
import { tvScale } from '@/lib/uiMode'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useToasts } from '@/composables/useToasts'
import { uiMode } from '@/composables/useUiMode'
import { keyboardSeen } from '@/lib/inputMode'
import { Badge, BadgeTone } from '@/design-system/components/badge'
import { GameHud } from '@/design-system/components/game-hud'
import { flow } from './gameFlow'
import type { InsetPx } from './inset'
import { quickMenuHintKeys } from './quickMenuHint'
import { hudSpeed, speedShown } from './session'
import { SLOW_PRESET, askSlowApply, slowConfirm } from './slowApply'
import { speedPlace, speedRoom } from './speedPlace'
import { useGameRect } from './useGameRect'

const props = defineProps<{
  speed: Speed
  /** Fast forward held (Tab, or the controller's turbo): `ffSpeed` is shown instead. */
  turboHeld: boolean
  ffSpeed: Speed
  paused: boolean
  /** Rewind is playing back (menu closed). */
  rewinding: boolean
  /** The emulated FPS, when the counter is on; null: off. */
  fps: number | null
  /** The open game's last stats: the speed it reaches (`hudSpeed`), E12's frames per second. */
  stats: Pick<Stats, 'speed' | 'measuredSpeed' | 'emuFps' | 'targetFps'> | null
  /** The quick menu is open: no hint. */
  menuOpen: boolean
  mode: VideoMode
  /** The edges the quick menu or the touch controls keep clear of the game. */
  inset: InsetPx
  /** The touch controls are on screen: the CSS px the system keeps at the top; null: they are not. */
  touchTop: number | null
  /** The frame size (the core's `started` event); null until known. */
  gameSize: { w: number; h: number } | null
  /** The open game's id: E12's Snackbar is about it. */
  gameId: string
}>()
const emit = defineEmits<{
  /** E12's preset confirmation opens (the game pauses, the interface takes the input) or goes. */
  overlay: [open: boolean]
}>()
const { t, te, n } = useI18n()
const toasts = useToasts()
const { touchDensity } = useDeviceLayout()

const rect = useGameRect({
  mode: () => props.mode,
  inset: () => props.inset,
  gameSize: () => props.gameSize,
})
// A place worked out from the window at run time: only a style can carry it. Before Rust places
// the game, the whole window.
const place = computed(() => {
  const r = rect.value
  if (!r) return undefined
  return { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` }
})

// The window and the inset in the layer's px, as the game's rectangle is; a resize gives a new
// rectangle, so the window is read again.
const speedAt = computed(() => {
  const r = rect.value
  if (!r) return null
  const z = uiZoom.value
  const tv = uiMode.tv ? tvScale(window.innerWidth, window.innerHeight) : null
  const room = speedRoom(tv)
  const { left, right, bottom } = props.inset
  // The system's top (camera, status bar) stands in for the Badge's own edge there, not on top of
  // it: a phone's band above the game is short.
  const top = Math.max(props.inset.top, (props.touchTop ?? 0) - room.edge)
  const area = {
    left: left / z,
    top: top / z,
    width: (window.innerWidth - left - right) / z,
    height: (window.innerHeight - top - bottom) / z,
  }
  return speedPlace(area, r, room, props.touchTop !== null)
})

const speedText = computed(() =>
  speedShown(props.turboHeld, props.speed)
    ? speedLabel(hudSpeed(props.turboHeld ? props.ffSpeed : props.speed, props.stats))
    : undefined,
)
const fpsText = computed(() =>
  props.fps === null
    ? undefined
    : t('hud.fps', { fps: n(props.fps, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) }),
)
// E12, live while it lasts: the frames per second now, of the target.
const slowText = computed(() => {
  const slow = flow.slow
  if (!slow) return null
  const s = props.stats
  return t('hud.slowFps', {
    fps: Math.round(s?.emuFps ?? slow.fps),
    target: Math.round(s?.targetFps ?? slow.target),
  })
})
// Its action is the one the old E12 dialog had: the lightest preset, after the settings presets'
// own confirmation, over the paused game (`overlay`), asked here or by the quick menu's Banner
// (slowApply.ts). Tied to the game: it goes when the game does.
// A short word on the bar («Alleggerisci»: the preset's name beside the text did not fit a phone),
// the preset named in its accessible name and in the confirmation.
watch(slowConfirm, open => emit('overlay', open))
const endConfirm = () => (slowConfirm.value = false)
// The menu closing (Home, which no Dialog takes) closes the confirmation asked from its Banner:
// the game must not run behind a question the controller cannot reach.
watch(
  () => props.menuOpen,
  open => {
    if (!open && slowConfirm.value) endConfirm()
  },
)
watch(
  () => flow.slow !== null,
  slow => {
    if (!slow) return
    toasts.notify(t('hud.slow'), {
      system: true,
      game: props.gameId,
      action: {
        label: t('hud.slowApply'),
        name: t('hud.slowApplyName', { preset: presetName(SLOW_PRESET, { t, te }) }),
        run: askSlowApply,
      },
    })
  },
)
onBeforeUnmount(() => {
  if (!slowConfirm.value) return
  slowConfirm.value = false
  emit('overlay', false)
})

const hint = computed(() => {
  if (!flow.hint || props.menuOpen) return undefined
  const keys = quickMenuHintKeys(
    touchDensity.value,
    keyboardSeen.value,
    uiMode.pad !== null,
    uiMode.tv,
  )
  if (!keys) return undefined
  return [keys.esc && t('flow.hintEsc'), keys.home && t('flow.hintHome')].filter(
    (k): k is string => !!k,
  )
})
</script>

<template>
  <div class="pointer-events-none fixed inset-0">
    <GameHud
      :speed="speedText"
      :speed-at="speedAt"
      :paused="paused"
      :fps="fpsText"
      :hint="hint"
      :game="place"
    >
      <Badge v-if="rewinding" :tone="BadgeTone.Cover">{{ t('hud.rewinding') }}</Badge>
      <Badge v-if="slowText" :tone="BadgeTone.Cover">{{ slowText }}</Badge>
    </GameHud>
  </div>
  <PresetConfirmDialog
    v-if="slowConfirm"
    :preset="SLOW_PRESET"
    @close="endConfirm"
    @applied="endConfirm"
  />
</template>
