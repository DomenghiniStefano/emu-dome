<script setup lang="ts">
// The in-game toolbar's layer (#245; App.vue mounts one per game, on a computer): the toolbar's
// state (useToolbar), its tools carried out (useToolbarTools), the bar, the two panels it hangs
// (saves, speed) and the restart question. Hidden while the quick menu is open.
import { computed, onBeforeUnmount, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { RefreshCw } from '@lucide/vue'
import { report } from '@/lib/errors'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import FlowDialog from '@/components/game/FlowDialog.vue'
import type { GameSession } from '@/components/game/useGameSession'
import type { ScreenStatusState } from '@/components/game/useScreenStatus'
import type { InputDisplay } from '@/components/input-display/useInputDisplay'
import type { KeyTable } from '@/components/key-table/useKeyTable'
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
const { t } = useI18n()
const { session } = props

const toolbar = useToolbar(() => !session.menuOpen.value)

// «Riavvia il gioco» asks first, as the quick menu does; the game waits for the answer.
const restartAsk = ref(false)
function askRestart() {
  restartAsk.value = true
  report(session.setOverlay(true))
}
function answerRestart(yes: boolean) {
  restartAsk.value = false
  if (yes) report(session.restart().then(() => session.setOverlay(false)))
  else report(session.setOverlay(false))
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
/** «Altri slot» and «Imposta le velocità»: the quick menu has them. */
function openQuickMenu(close: () => void) {
  close()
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
  >
    <template #panel="{ id, close }">
      <ToolbarSavesPanel
        v-if="id === ToolId.Slots && game"
        :game="game"
        :current-slot="session.comboSlot.value"
        @save="slot => report(session.save(slot))"
        @load="slot => loadSlot(slot, close)"
        @more="openQuickMenu(close)"
      />
      <ToolbarSpeedPanel
        v-else-if="id === ToolId.Speed"
        :speed="session.speed.value"
        @speed="s => report(session.setSpeed(s))"
        @more="openQuickMenu(close)"
      />
    </template>
  </GameToolbar>

  <FlowDialog
    v-if="restartAsk"
    :title="t('qm.restartTitle')"
    :icon="RefreshCw"
    @back="answerRestart(false)"
  >
    <p class="m-legacy-0">{{ t('qm.restartText') }}</p>
    <template #actions>
      <Button :variant="ButtonVariant.Soft" :size="ButtonSize.Medium" @click="answerRestart(false)">
        {{ t('qm.cancel') }}
      </Button>
      <Button
        :variant="ButtonVariant.DangerOutline"
        :size="ButtonSize.Medium"
        :icon="RefreshCw"
        data-nav-initial
        @click="answerRestart(true)"
      >
        {{ t('qm.restartConfirm') }}
      </Button>
    </template>
  </FlowDialog>
</template>
