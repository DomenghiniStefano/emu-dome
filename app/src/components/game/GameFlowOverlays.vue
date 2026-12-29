<script setup lang="ts">
// What the game flow shows over the game or the shell (Screens 04 «Avvio e chiusura del gioco»):
// G01 starting (with G03, the saves coming down from Google Drive, and #195's wait for another
// device), G02 cannot start (G06's quick-menu hint is the HUD's, GameHud.vue), «Chiudere senza salvare?»
// (closeAsk.ts), G14 closing, the resume question, E04 the in-game save cannot be read, E11 the emulator
// stopped (E12, slower than normal, is the HUD's badge and Snackbar, not a Dialog). State in gameFlow.ts;
// App.vue reacts to the emitted choices.
import { computed, ref, watch } from 'vue'
import { useI18n, type MessageKey } from '@/i18n/typed'
import type { ClosingStep, GameInfo, LibraryGame } from '@/emu'
import { CoverSize, GameCover } from '@/design-system/components/game-cover'
import { CloseState, GameOpen, OpenState } from '@/design-system/components/game-open'
import { Progress, ProgressOutcome } from '@/design-system/components/progress'
import CloudLaunchWait from '@/components/cloud/CloudLaunchWait.vue'
import CloudPull from '@/components/cloud/CloudPull.vue'
import { coverOf } from '@/components/cover/coverOf'
import { savedOnClose, type CloseAnswer } from './closeAsk'
import { progressOf, transferShare } from '@/components/cloud/cloud'
import { cloud } from '@/components/cloud/cloudState'
import { flow, sceneDived, type ResumeAnswer } from './gameFlow'
import { closeStateOf, openStateOf } from './sceneState'
import CloseUnsavedDialog from './CloseUnsavedDialog.vue'
import CrashDialog from './CrashDialog.vue'
import GameScene from './GameScene.vue'
import ResumeDialog from './ResumeDialog.vue'
import SaveBrokenDialog from './SaveBrokenDialog.vue'
import StartFailedDialog from './StartFailedDialog.vue'
import { LAUNCH_LAYER, SCENE_STATUS, sceneHaze } from './scene'

const props = defineProps<{
  /** The open game: the resume question names it, says when its save was made, and shows
   * «Riprendi» unavailable with its `stateLoadBlock`; G14 names it when the app closes. */
  game: GameInfo | null
  /** The library game that is open (none for a file): G14 takes its cover back when the app
   * closes. */
  playing?: LibraryGame | null
}>()
const emit = defineEmits<{
  startErrorClose: []
  resume: [ResumeAnswer]
  crashCopy: []
  crashLibrary: []
  crashResume: []
  brokenUse: []
  brokenPlay: []
  brokenClose: []
  brokenFolder: []
  closeAnswer: [CloseAnswer]
}>()

const { t } = useI18n()
const pull = computed(() => progressOf(cloud.progress, 'pulling', null))
// #195: waiting for another device.
const wait = computed(() => cloud.launchWait)

// G01: the cover the scene builds (a file's: generated from its title), and its console.
const launchCover = computed(() => {
  const l = flow.launching
  if (!l) return null
  return l.game ? coverOf(l.game) : { title: l.title, color: l.colour ?? '' }
})
const launchConsole = computed(() => {
  const id = flow.launching?.game?.console
  return id ? t(`console.${id}`) : undefined
})
// G03: the quarters downloaded, kept once the pull is over (until «Pronto»), so the scene does not
// compose again from nothing; forgotten when the launch ends. Only a pull with bytes to bring
// counts: one that only checks Drive (`Pulling (0, 0)`, also when nothing is new) leaves the scene
// composing itself as without Drive.
const pulled = ref<OpenState | null>(null)
watch(pull, p => {
  const share = transferShare(p)
  if (share !== null) pulled.value = openStateOf(share)
})
watch(
  () => flow.launching,
  l => {
    if (!l) pulled.value = null
  },
)
const openState = computed(() =>
  flow.launching?.ready ? OpenState.Ready : (pulled.value ?? OpenState.Start),
)

// G14: a game closing to the library (`flow.closing`), or with the app (the window's X, a quit:
// the close flow alone runs, so the open game's title, cover and what `setting` writes; a file
// has no cover, the game's colour then). Closed while G01 still plays: the game G01 opens, over
// its scene; Rust held the game, never shown, so only its in-game save is written.
const closing = computed(() => {
  if (flow.closing) return flow.closing
  if (!flow.ending) return null
  const g = props.game
  if (g) {
    const saved = savedOnClose('setting', g.autosaveOnExit, flow.resumeAsk)
    return { title: g.title, saved, game: props.playing ?? null }
  }
  const l = flow.launching
  return l ? { title: l.title, saved: null, game: l.game } : null
})
const STEP_NAMES: Record<ClosingStep, MessageKey> = {
  gameSave: 'flow.stepInGame',
  autoSave: 'flow.stepAuto',
  quickSlot: 'flow.stepQuick',
}
// The frame's bar names the write running and counts it («Slot automatico», «1 di 2»): the writes
// `emu://closing` names, out of the ones the close makes (`savedOnClose`). Before the first is
// named, the bar names them all, uncounted.
const closeSteps = computed(() => {
  const saved = closing.value?.saved ?? null
  const state =
    saved === 'auto' ? [t('flow.stepAuto')] : saved === 'quick' ? [t('flow.stepQuick')] : []
  const running = flow.closeSteps.at(-1)
  if (!running) return { label: [...state, t('flow.stepInGame')].join(' · '), detail: undefined }
  const total = state.length + 1
  return {
    label: t(STEP_NAMES[running]),
    detail: total > 1 ? t('flow.stepCount', { n: flow.closeSteps.length, total }) : undefined,
  }
})
const closeScene = computed(() => {
  const c = closing.value
  if (!c) return null
  const slot = c.saved === 'auto' || c.saved === 'quick'
  // «Torna alla libreria» from the resume question writes nothing: no step, no «Salvato».
  const nothing = c.saved === 'nothing'
  const saved = !nothing && flow.closePhase === 'saved'
  return {
    title: t('flow.closing', { title: c.title }),
    state: nothing ? CloseState.Step2 : closeStateOf(flow.closePhase, slot),
    colour: c.game?.colour ?? null,
    src: c.game ? coverOf(c.game).src : undefined,
    label: nothing ? undefined : saved ? t('closing.saved') : closeSteps.value.label,
    detail: nothing || saved ? undefined : closeSteps.value.detail,
    value: saved ? 100 : null,
    outcome: saved ? ProgressOutcome.Done : ProgressOutcome.Running,
  }
})
// The scenes' live region (item 45: always in the page, so the first message is read).
const sceneStatus = computed(() =>
  closeScene.value
    ? [closeScene.value.title, closeScene.value.label, closeScene.value.detail]
        .filter(Boolean)
        .join(' · ')
    : flow.launching
      ? `${flow.launching.title} · ${t(flow.launching.ready ? 'flow.ready' : 'flow.starting')}`
      : '',
)
</script>

<template>
  <!-- G01: Domì builds the cover, «Avvio in corso», then «Pronto» and the dive into the game; the
       waits draw their own Progress and buttons in the foot. -->
  <div v-if="flow.launching && launchCover" :class="LAUNCH_LAYER">
    <GameOpen
      :title="flow.launching.title"
      :console-name="launchConsole"
      :state="openState"
      :src="launchCover.src"
      :style="sceneHaze(flow.launching.colour)"
      @dived="sceneDived"
    >
      <template #cover><GameCover v-bind="launchCover" :size="CoverSize.Hero" /></template>
      <!-- #195: another device still has the game, or its saves are going up. -->
      <CloudLaunchWait v-if="wait" :wait="wait" />
      <!-- G03 (#31): the newest saves coming down from Google Drive first. -->
      <CloudPull v-else-if="pull" :progress="pull" />
      <Progress v-else-if="flow.launching.ready" :label="t('flow.ready')" :value="100" />
      <Progress v-else :label="t('flow.starting')" />
    </GameOpen>
  </div>

  <!-- Over the quick menu; gone when the game closes some other way or stops (E11). -->
  <CloseUnsavedDialog
    v-if="flow.closeAsk && !flow.ending && !flow.crashed"
    :resume="flow.closeAsk.resume"
    :quick="flow.closeAsk.quick"
    @answer="a => emit('closeAnswer', a)"
  />

  <!-- G14: the scene follows the close flow's phases; the bar names the write running. It stays behind ClosingAsk (slow or failed save) as
       a04-016 / -017 draw it, and replaces the desktop's «Salvataggio in corso» Snackbar
       (a04-018). -->
  <GameScene v-if="closeScene" v-bind="closeScene" />
  <p role="status" :class="SCENE_STATUS">{{ sceneStatus }}</p>

  <StartFailedDialog
    v-if="flow.startError"
    :title="flow.startError.title"
    :reason="flow.startError.reason"
    :file="flow.startError.file"
    :path="flow.startError.path"
    @close="emit('startErrorClose')"
  />

  <SaveBrokenDialog
    v-if="flow.saveBroken"
    :title="flow.saveBroken.title"
    :backup-at="flow.saveBroken.backupAt"
    :busy="flow.saveBroken.busy"
    :opening="flow.saveBroken.opening"
    @use="emit('brokenUse')"
    @play="emit('brokenPlay')"
    @folder="emit('brokenFolder')"
    @close="emit('brokenClose')"
  />

  <ResumeDialog
    v-if="flow.resumeAsk && game"
    :game="game"
    @answer="resume => emit('resume', resume)"
  />

  <CrashDialog
    v-if="flow.crashed"
    :console-id="flow.crashed.console"
    :saved-at="flow.crashed.at"
    @copy="emit('crashCopy')"
    @library="emit('crashLibrary')"
    @resume="emit('crashResume')"
  />
</template>
