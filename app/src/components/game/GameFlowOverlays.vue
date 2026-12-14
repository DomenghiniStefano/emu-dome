<script setup lang="ts">
// What the game flow shows over the game or the shell (boards «Stati» and «Errori»):
// G01 starting (with G03, the saves coming down from Google Drive), G02 cannot start, G06 the
// quick-menu hint, «Chiudere senza salvare?» (closeAsk.ts), G14 closing, the resume question, E04
// the in-game save cannot be read, E11 the emulator stopped, E12 slower than normal.
// State in gameFlow.ts; App.vue reacts to the emitted choices.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import CloudLaunchWait from '@/components/cloud/CloudLaunchWait.vue'
import CloudPull from '@/components/cloud/CloudPull.vue'
import type { CloseAnswer } from './closeAsk'
import { progressOf, transferShare } from '@/components/cloud/cloud'
import { cloud } from '@/components/cloud/cloudState'
import { waitShare } from '@/components/cloud/launchWait'
import { flow } from './gameFlow'
import CloseUnsavedDialog from './CloseUnsavedDialog.vue'
import CrashDialog from './CrashDialog.vue'
import GameScene from './GameScene.vue'
import QuickMenuHint from './QuickMenuHint.vue'
import ResumeDialog from './ResumeDialog.vue'
import SaveBrokenDialog from './SaveBrokenDialog.vue'
import SlowDialog from './SlowDialog.vue'
import StartFailedDialog from './StartFailedDialog.vue'
import type { StateLoadBlock } from '@/emu'

defineProps<{
  /** The open game's `stateLoadBlock`: the resume question shows «Riprendi» disabled with it. */
  loadBlock: StateLoadBlock | null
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
// #195: waiting for another device; its push's share once its size is known.
const wait = computed(() => cloud.launchWait)
const share = computed(() =>
  wait.value ? waitShare(wait.value.done, wait.value.total) : transferShare(pull.value),
)
</script>

<template>
  <GameScene
    v-if="flow.launching"
    :title="flow.launching.title"
    :colour="flow.launching.colour"
    :value="share"
  >
    <!-- #195: another device still has the game, or its saves are going up. -->
    <CloudLaunchWait v-if="wait" :wait="wait" />
    <!-- G03 (#31): the newest saves coming down from Google Drive first. -->
    <CloudPull v-else-if="pull" :progress="pull" />
    <div v-else class="text-legacy-ink-muted">{{ t('flow.starting') }}</div>
  </GameScene>

  <!-- Over the quick menu; gone when the game closes some other way or stops (E11). -->
  <CloseUnsavedDialog
    v-if="flow.closeAsk && !flow.ending && !flow.crashed"
    :resume="flow.closeAsk.resume"
    @answer="a => emit('closeAnswer', a)"
  />

  <GameScene
    v-if="flow.closing"
    :title="t('flow.closing', { title: flow.closing.title })"
    :held="closingAsks"
  >
    <ul class="m-legacy-0 list-none p-legacy-0 text-center text-legacy-ink-muted">
      <li v-if="flow.closing.saved === 'auto'">{{ t('flow.stepAuto') }}</li>
      <li v-else-if="flow.closing.saved === 'quick'">{{ t('flow.stepQuick') }}</li>
      <li>{{ t('flow.stepInGame') }}</li>
    </ul>
  </GameScene>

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
    v-if="flow.resumeAsk"
    :load-block="loadBlock"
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
