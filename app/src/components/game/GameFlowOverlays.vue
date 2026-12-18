<script setup lang="ts">
// What the game flow shows over the game or the shell (Screens 04 «Avvio e chiusura del gioco»):
// G01 starting (with G03, the saves coming down from Google Drive, and #195's wait for another
// device), G02 cannot start, G06 the quick-menu hint, «Chiudere senza salvare?» (closeAsk.ts), G14
// closing, the resume question, E04 the in-game save cannot be read, E11 the emulator stopped, E12
// slower than normal. State in gameFlow.ts; App.vue reacts to the emitted choices.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import type { GameInfo } from '@/emu'
import CloudLaunchWait from '@/components/cloud/CloudLaunchWait.vue'
import CloudPull from '@/components/cloud/CloudPull.vue'
import type { CloseAnswer } from './closeAsk'
import { progressOf } from '@/components/cloud/cloud'
import { cloud } from '@/components/cloud/cloudState'
import { flow } from './gameFlow'
import CloseUnsavedDialog from './CloseUnsavedDialog.vue'
import CrashDialog from './CrashDialog.vue'
import GameScene from './GameScene.vue'
import QuickMenuHint from './QuickMenuHint.vue'
import ResumeDialog from './ResumeDialog.vue'
import SaveBrokenDialog from './SaveBrokenDialog.vue'
import SlowDialog from './SlowDialog.vue'
import StartFailedDialog from './StartFailedDialog.vue'
import { SCENE_STATUS } from './scene'

defineProps<{
  /** The open game: the resume question names it, says when its save was made, and shows
   * «Riprendi» unavailable with its `stateLoadBlock`. */
  game: GameInfo | null
  /** The close flow asks (ClosingAsk: the saves failed or are slow): the closing scene's bar
   * stops moving meanwhile (#161). */
  closingAsks?: boolean
}>()
const emit = defineEmits<{
  startErrorClose: []
  resume: [boolean]
  crashCopy: []
  crashLibrary: []
  crashResume: []
  slowClose: []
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

// G14: what the close writes (`savedOnClose`), as the frame's bar names its step; Rust tells no
// step while it runs, so the bar names them all.
const closeSteps = computed(() => {
  const saved = flow.closing?.saved ?? null
  const first =
    saved === 'auto' ? [t('flow.stepAuto')] : saved === 'quick' ? [t('flow.stepQuick')] : []
  return [...first, t('flow.stepInGame')].join(' · ')
})
// The scenes' live region (item 45: always in the page, so the first message is read).
const sceneStatus = computed(() =>
  flow.closing
    ? `${t('flow.closing', { title: flow.closing.title })} · ${closeSteps.value}`
    : flow.launching
      ? `${flow.launching.title} · ${t('flow.starting')}`
      : '',
)
</script>

<template>
  <!-- G01: «Avvio in corso»; the waits draw their own Progress and buttons. -->
  <GameScene
    v-if="flow.launching"
    :title="flow.launching.title"
    :colour="flow.launching.colour"
    :label="wait || pull ? undefined : t('flow.starting')"
  >
    <!-- #195: another device still has the game, or its saves are going up. -->
    <CloudLaunchWait v-if="wait" :wait="wait" />
    <!-- G03 (#31): the newest saves coming down from Google Drive first. -->
    <CloudPull v-else-if="pull" :progress="pull" />
  </GameScene>

  <!-- Over the quick menu; gone when the game closes some other way or stops (E11). -->
  <CloseUnsavedDialog
    v-if="flow.closeAsk && !flow.ending && !flow.crashed"
    :resume="flow.closeAsk.resume"
    @answer="a => emit('closeAnswer', a)"
  />

  <!-- G14: the bar names what the close writes; Rust tells no step, only the phases. -->
  <GameScene
    v-if="flow.closing"
    :title="t('flow.closing', { title: flow.closing.title })"
    :label="closeSteps"
    :held="closingAsks"
  />
  <p role="status" :class="SCENE_STATUS">{{ sceneStatus }}</p>

  <QuickMenuHint :shown="flow.hint" />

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

  <SlowDialog
    v-if="flow.slow"
    :fps="flow.slow.fps"
    :target="flow.slow.target"
    @close="emit('slowClose')"
  />
</template>
