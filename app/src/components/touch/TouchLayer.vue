<script setup lang="ts">
// The touch controls over the game (Trello #29, C05 / C08): glass controls (the Pad variants, the
// skin of `touch.tskin`) where the layout of this console and orientation puts them, the default
// or the user's own (`touch.tport` / `touch.tland`, C06), faded by `touch.topac` and each
// control's opacity. Each control keeps its own pointer, so several are held at once; the layer
// lets touches through except on the controls.
// - Hidden under the quick menu, and while a controller is connected with `touch.tpad`; faded
//   after `touch.thide` without a touch (still pressable, so the touch that wakes them counts).
// - The layout keeps its part of the window clear of the game (`inset`, App.vue's
//   `session.setInset`, as the quick menu does): upright the band at the bottom, the game right
//   above it; on its side the two columns, the game between them (#29).
// - The touchpad (#244): the free room above / below a GB / GBC / GBA game upright, or a DS game's
//   bottom screen when the game asks for it, moves the game like a stick (TouchpadLayer,
//   usePadRegions, touchpad.ts); on with the controls, off when they are hidden. A game whose
//   bottom screen is the pad never gets the stylus (`stylus`: App.vue takes it off).
// - E14: the last controller gone while playing (ControllerLostDialog, useControllerLoss).
// App.vue mounts it on a touch screen while a game is open.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import type { ConsoleId, CustomScreen, TouchControl as Control, VideoMode } from '@/emu'
import { flow } from '@/components/game/gameFlow'
import { NO_INSET, type InsetPx } from '@/components/game/inset'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import ControllerLostDialog from './ControllerLostDialog.vue'
import TouchControl from './TouchControl.vue'
import TouchpadLayer from './TouchpadLayer.vue'
import { gameButton } from './touchControls'
import {
  activeLayout,
  isDualScreen,
  orientationOf,
  playInset,
  playPlacement,
  reservedInset,
} from './touchLayout'
import { padMode } from './touchpad'
import { hideAfterMs, touchShown } from './touchVisibility'
import { useControllerLoss } from './useControllerLoss'
import { usePadRegions } from './usePadRegions'
import { useTouchPlay } from './useTouchPlay'
import { useTouchSetup } from './useTouchSetup'
import { useArea, useControlBoxes, useIdleFade } from './useTouchView'

const props = defineProps<{ console: ConsoleId; menuOpen: boolean; videoMode: VideoMode }>()
const emit = defineEmits<{
  menu: []
  /** The edges the controls keep clear of the game, CSS px (none while hidden). */
  inset: [InsetPx]
  /** Where the layout in use puts the game's screens (none: the game's own layout). */
  placement: [CustomScreen[]]
  /** E14 paused the game, or let it go on. */
  paused: [boolean]
  /** This DS game's bottom screen is the touchpad: the stylus is off (#244). */
  stylusOff: [boolean]
}>()
const { t } = useI18n()

const root = ref<HTMLElement | null>(null)
const { setup, prefs } = useTouchSetup(() => props.console)
const area = useArea()
const orientation = computed(() => orientationOf(area.value))
const layout = computed(() =>
  setup.value
    ? activeLayout(
        props.console,
        setup.value,
        orientation.value,
        prefs.value[orientation.value],
        area.value,
      )
    : { controls: [], screens: [] },
)
const { boxOf } = useControlBoxes(root, () => layout.value)

const device = useDeviceLayout().device
/** Something of the game flow holds the game (a question, the game closing). */
const busy = () =>
  flow.ending ||
  flow.resumeAsk ||
  !!flow.closing ||
  !!flow.crashed ||
  !!flow.startError ||
  !!flow.saveBroken
const loss = useControllerLoss({
  device: () => device.value,
  menuOpen: () => props.menuOpen,
  busy,
  choice: () => prefs.value.lost,
  paused: on => emit('paused', on),
})
onMounted(() => void loss.listen())

const visibility = () => ({
  touch: true,
  inGame: true,
  menuOpen: props.menuOpen,
  editing: false,
  hideWithPad: prefs.value.hideWithPad,
  controllers: loss.pads.value.length,
})
const shown = computed(() => touchShown(visibility()))
// The quick menu only covers the controls and `touch.thide` only fades them: the placement stays.
// A controller with `touch.tpad` withdraws them, and the placement with them.
const controlsInUse = computed(() => touchShown({ ...visibility(), menuOpen: false }))
const faded = useIdleFade(() => hideAfterMs(prefs.value.hide))
const play = useTouchPlay(() => prefs.value.haptics)

const behaviour = (c: Control) => c.behaviour
const latched = (c: Control) => {
  const b = gameButton(c.id)
  return b !== null && play.latched.value.has(b)
}

// Nothing stays pressed when the controls go away (the menu, a controller, the game closing).
watch(shown, on => on || play.releaseAll())

// The placement goes before the inset of the same change; the menu does not hold it back.
watch(
  [layout, controlsInUse],
  () => emit('placement', playPlacement(layout.value, controlsInUse.value)),
  { flush: 'post', immediate: true },
)
// The edges the controls keep clear of the game (the quick menu keeps its own while open).
const controlsInset = computed(() =>
  playInset(layout.value, shown.value, () =>
    reservedInset(layout.value, area.value, boxOf, isDualScreen(props.console)),
  ),
)
watch(
  [controlsInset, () => props.menuOpen],
  () => {
    if (props.menuOpen) return
    emit('inset', controlsInset.value)
  },
  { flush: 'post', immediate: true },
)

// The touchpad (#244): where it is, from the game's placements in the room the controls leave.
const pad = padMode(props.console)
const padRegions = usePadRegions({
  console: () => props.console,
  videoMode: () => props.videoMode,
  area: () => area.value,
  inset: () => controlsInset.value,
  active: () => shown.value && !busy() && !loss.asking.value,
  choices: () => ({ free: prefs.value.freePad, bottomScreen: prefs.value.bottomPad }),
})
// The stylus is off for the whole game while its bottom screen is the pad, whatever hides the
// controls: a touch there is never the stylus. Until the settings are read the stylus stays.
watch(
  () => !!setup.value && isDualScreen(props.console) && prefs.value.bottomPad,
  off => emit('stylusOff', off),
  { immediate: true },
)
onBeforeUnmount(() => {
  play.releaseAll()
  emit('placement', [])
  emit('inset', NO_INSET)
  emit('stylusOff', false)
})
</script>

<template>
  <div
    ref="root"
    class="pointer-events-none fixed inset-legacy-0 touch-none select-none"
    :aria-label="t('touch.label')"
  >
    <TouchpadLayer
      v-if="padRegions.length > 0"
      :regions="padRegions"
      :area="area"
      :mode="pad"
      :skin="prefs.skin"
      :opacity="prefs.opacity"
      @dirs="play.setPadDirs"
      @stick="(x, y) => play.stick('circlePad', x, y)"
    />
    <div
      v-if="shown"
      class="absolute inset-legacy-0 transition-opacity duration-legacy-scene"
      :class="faded ? 'opacity-0' : ''"
    >
      <TouchControl
        v-for="c in layout.controls"
        :key="c.id"
        :control="c"
        :skin="prefs.skin"
        :opacity="prefs.opacity"
        :latched="latched(c)"
        interactive
        @down="b => play.down(b, behaviour(c))"
        @up="b => play.up(b, behaviour(c))"
        @dirs="play.setDirs"
        @stick="play.stick"
        @menu="emit('menu')"
      />
    </div>
    <ControllerLostDialog
      v-if="loss.asking.value"
      @wait="loss.wait"
      @touch="loss.continueWithTouch"
    />
  </div>
</template>
