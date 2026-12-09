<script setup lang="ts">
// The quick menu's main screen under the quick saves (G07, «Tel-MenuRapido3»): the speed, then
// on desktop the tools (the pages are the pause's tabs, #381), on the phone's sheet the grid that
// holds both. What a tool does is the menu's (QuickMenu.vue `runTool`).
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import type { ScreenStatus, SettingValue, Speed } from '@/emu'
import PhoneGrid from './PhoneGrid.vue'
import SpeedPicker from './SpeedPicker.vue'
import type { MenuHints } from './hints'
import ToolTiles from './ToolTiles.vue'
import type { SpeedChoice } from './speedChoices'
import { quickTools, toolReasons, toolsNotYet, type Tool } from './tools'
import { QuickMenuView } from './view'

const props = defineProps<{
  choices: SpeedChoice[]
  speed: Speed
  ffOption: SettingValue | null
  slowOption: SettingValue | null
  /** The phone held upright: the bottom sheet. */
  sheet: boolean
  /** The phone, upright or not (its own tools). */
  phone: boolean
  /** NDS and 3DS: their screen tools. */
  dualScreen: boolean
  muted: boolean
  fullscreen: boolean
  /** Whether the game's emulator takes cheats. */
  cheats: boolean
  /** The open game's screens: swap and the lid pressed, the lid disabled where there is none. */
  screens: ScreenStatus | null
  /** The keys at the right of the entries that have one (desktop). */
  hints: MenuHints
}>()
const emit = defineEmits<{
  speed: [Speed]
  open: [QuickMenuView, Event]
  run: [Tool, Event]
}>()

const { t } = useI18n()

const tools = computed(() =>
  quickTools({
    phone: props.phone,
    dualScreen: props.dualScreen,
    muted: props.muted,
    fullscreen: props.fullscreen,
    cheats: props.cheats,
    screens: props.screens,
  }),
)
/** The note under the tools: why each disabled one cannot be used. */
const note = computed(() => {
  const names = toolsNotYet(tools.value)
    .map(key => t(key))
    .join(', ')
  const lines = toolReasons(tools.value).map(key => t(key))
  if (names) lines.unshift(t('qm.toolsNotYet', { names }))
  return lines.join(' ')
})
</script>

<template>
  <SpeedPicker
    :choices="choices"
    :speed="speed"
    :ff-option="ffOption"
    :slow-option="slowOption"
    :hint="hints.ff"
    @speed="s => emit('speed', s)"
    @set-speeds="e => emit('open', QuickMenuView.Speed, e)"
  />
  <ToolTiles
    v-if="!sheet"
    :tools="tools"
    :hints="hints"
    :note="note"
    @run="(tool, e) => emit('run', tool, e)"
  />
  <PhoneGrid
    v-else
    :tools="tools"
    :note="note"
    @open="(view, e) => emit('open', view, e)"
    @run="(tool, e) => emit('run', tool, e)"
  />
</template>
