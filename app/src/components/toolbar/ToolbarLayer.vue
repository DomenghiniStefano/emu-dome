<script setup lang="ts">
// The in-game toolbar's layer (#245; App.vue mounts one per game, on a computer): the toolbar's
// state (useToolbar), its tools carried out (useToolbarTools), the bar, the two panels it hangs
// (saves, speed) and the restart question (the quick menu's RestartConfirm). Hidden while the
// quick menu is open.
import { computed, onBeforeUnmount, ref } from 'vue'
import { report } from '@/lib/errors'
import { flow } from '@/components/game/gameFlow'
import type { GameSession } from '@/components/game/useGameSession'
import type { ScreenStatusState } from '@/components/game/useScreenStatus'
import type { InputDisplay } from '@/components/input-display/useInputDisplay'
import type { KeyTable } from '@/components/key-table/useKeyTable'
import RestartConfirm from '@/components/quick-menu/RestartConfirm.vue'
import { splitTools, ToolId } from './toolbarTools'
import GameToolbar from './GameToolbar.vue'
import ToolbarSavesPanel from './ToolbarSavesPanel.vue'
import ToolbarSpeedPanel from './ToolbarSpeedPanel.vue'
import { useToolbar } from './useToolbar'
import { useToolbarTools } from './useToolbarTools'

const props = defineProps<{
  session: GameSession
  screens: ScreenStatusState
  keyTable: KeyTable
  inputDisplay: InputDisplay
}>()
const { session } = props

const toolbar = useToolbar(() => !session.menuOpen.value)

// «Riavvia il gioco» asks first, as the quick menu does; the game waits for the answer. While the
// core starts over the question stays, both its buttons waiting (RestartConfirm), then it goes;
// while a load runs «Riavvia il gioco» waits with the reason, and a refused restart keeps it up.
const restartAsk = ref(false)
function askRestart() {
  restartAsk.value = true
  report(session.setOverlay(true))
}
function cancelRestart() {
  restartAsk.value = false
  report(session.setOverlay(false))
}
function confirmRestart() {
  report(
    session.restart().then(done => {
      if (!done) return
      restartAsk.value = false
      return session.setOverlay(false)
    }),
  )
}

const tools = useToolbarTools(
  session,
  props.screens,
  props.keyTable,
  props.inputDisplay,
  askRestart,
)
const split = computed(() => splitTools(tools.all.value, toolbar.pins.value))
const game = computed(() => session.game.value)
// The game closes or the layer goes with a panel open: the interface gives the input back.
onBeforeUnmount(() => {
  if (session.overlayOpen.value) report(session.setOverlay(false))
})

function overlay(open: boolean) {
  // The restart question holds the overlay itself.
  if (restartAsk.value) return
  report(session.setOverlay(open))
}
/** A panel's foot («Altri slot e salvataggi», «Imposta le velocità»): the quick menu has them. */
function openQuickMenu() {
  report(session.setMenu(true))
}
function loadSlot(slot: number, close: () => void) {
  close()
  report(session.loadFromMenu(slot))
}
</script>

<template>
  <GameToolbar
    v-if="toolbar.shown.value"
    :bar="split.bar"
    :more="split.more"
    :edge="toolbar.edge.value"
    :mode="toolbar.mode.value"
    :locked="toolbar.locked.value"
    :pins="toolbar.pins.value"
    @edge="toolbar.setEdge"
    @mode="toolbar.setMode"
    @lock="toolbar.setLocked"
    @pin="toolbar.setPinned"
    @over="toolbar.setOver"
    @hold="toolbar.hold"
    @overlay="overlay"
    @quick-menu="openQuickMenu"
  >
    <template #panel="{ id, close }">
      <ToolbarSavesPanel
        v-if="id === ToolId.Slots && game"
        :game="game"
        :current-slot="session.comboSlot.value"
        @save="slot => report(session.save(slot))"
        @load="slot => loadSlot(slot, close)"
      />
      <ToolbarSpeedPanel
        v-else-if="id === ToolId.Speed"
        :speed="session.speed.value"
        @speed="s => report(session.setSpeed(s))"
      />
    </template>
  </GameToolbar>

  <RestartConfirm
    v-if="restartAsk"
    :restarting="flow.menuAction === 'restart'"
    :waiting="flow.menuAction !== null && flow.menuAction !== 'restart'"
    @cancel="cancelRestart"
    @confirm="confirmRestart"
  />
</template>
