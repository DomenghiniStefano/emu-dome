<script setup lang="ts">
// The first run (SCHERMATE.md «01 · Primo avvio», riferimento/ds/Onboarding.md; frames a01-100 …
// a01-153), shown once per device (App.vue asks `emu.firstRun.show`):
// - the splash (`ed-splash`, 1.8 s); in TV it is all there is, then the library (the first run is
//   recorded as done);
// - the presentation: the welcome (the language in the corner), «I tuoi giochi», «Salvataggi»,
//   «In gioco», with «Salta la presentazione» but on the last one;
// - the setup: «Passo 1 di 3» the game folders, 2 the controller, 3 the saves of another emulator
//   (only with games in the library: they are matched to them), then «Tutto pronto».
// Drawn by the design system's OnboardingLayout (the scene of each step and state, its progress);
// the layout follows the device: the phone upright, on its side, a computer.
// Controller: one nav scope; B and Esc go back (not on the controller step, where B is a button to
// try), the first focus on the step's High.
import type { Component } from 'vue'
import { computed, nextTick, ref, useId, watch } from 'vue'
import { ArrowRight, ChevronLeft, FolderOpen, Library, SkipForward } from '@lucide/vue'
import { useI18n, type MessageKey } from '@/i18n/typed'
import { useErrorSink } from '@/composables/useToasts'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useAddGames } from '@/composables/useAddGames'
import { uiMode } from '@/composables/useUiMode'
import { focusInitial, useNavScope } from '@/nav'
import { library } from '@/lib/library'
import { coverOf } from '@/components/cover/coverOf'
import { AppBarBack } from '@/design-system/components/app-shell'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import {
  OnbForm,
  OnboardingLayout,
  Splash,
  SplashForm,
  type OnbWords,
} from '@/design-system/components/onboarding'
import LanguageMenu from './LanguageMenu.vue'
import OnbHead from './OnbHead.vue'
import ShowStep from './ShowStep.vue'
import { readyCovers } from './library'
import {
  Step,
  footActions,
  foldersState,
  isShowStep,
  stepNumber,
  stepScene,
  type FootAction,
  type SetupStep,
  type StepContext,
} from './steps'
import { useFirstRunSteps } from './useFirstRunSteps'
import { useLanguageChoice } from './useLanguageChoice'

const emit = defineEmits<{ done: [] }>()
const { t } = useI18n()
const failWith = useErrorSink()
const titleId = useId()

const layout = useDeviceLayout()
const form = computed<OnbForm>(() => {
  if (layout.phone.value) return OnbForm.Phone
  return layout.touchDensity.value ? OnbForm.Landscape : OnbForm.Desktop
})
const touch = layout.touchDensity

const games = computed(() => library.games.length > 0)
const { step, next, back, skipShow, finish } = useFirstRunSteps(() => games.value, {
  error: failWith,
  done: () => emit('done'),
})
const language = useLanguageChoice(failWith)
const languageOpen = ref(false)
const adding = useAddGames()

// ---- The splash ----
const splash = ref(true)
/** The splash is over: in TV the first run is the splash alone, then the library. */
function splashDone() {
  if (uiMode.tv) void finish()
  else splash.value = false
}

// ---- The step and its state ----
const context = computed<StepContext>(() => ({
  folders: foldersState(library),
  pad: false,
  tried: false,
  imported: false,
  games: games.value,
}))
const scene = computed(() => stepScene(step.value, context.value))
const number = computed(() => stepNumber(step.value))
const progressLabel = computed(() =>
  isShowStep(step.value) ? t('firstRun.showOf', { n: number.value, total: 4 }) : undefined,
)
const SETUP_TITLE: Record<SetupStep, MessageKey> = {
  folders: 'firstRun.games.title',
  controller: 'firstRun.controller.title',
  saves: 'firstRun.saves.title',
  ready: 'firstRun.ready.title',
}

/** The interface's words the presentation's scenes show: the library's, the resume card's, the
 * quick menu's. */
const words = computed<OnbWords>(() => ({
  library: t('shell.library'),
  resumeFrom: t('ds.game.from', { from: t('library.continue.fromAuto') }),
  resume: t('ds.game.resume'),
  auto: t('qm.auto'),
  every: t('settings.saves.autoq.option.5min'),
  sharp: t('qm.picks.sharp'),
  lcd: t('qm.picks.lcd'),
  crt: t('qm.picks.crt'),
  speed: t('ds.speed.label'),
  normal: t('ds.speed.normal'),
  fast: t('ds.speed.fast'),
}))
/** The library's covers on the scene's cartridges (none: they keep their colour). */
const covers = computed(() => readyCovers(library.games, 5).map(g => coverOf(g).src ?? ''))

// ---- The foot ----
const ACTIONS: Record<FootAction, { key: MessageKey; icon: Component }> = {
  next: { key: 'firstRun.next', icon: ArrowRight },
  skip: { key: 'firstRun.skip', icon: SkipForward },
  skipShow: { key: 'firstRun.skipShow', icon: SkipForward },
  pick: { key: 'library.chooseFolder', icon: FolderOpen },
  pickOther: { key: 'firstRun.games.pickOther', icon: FolderOpen },
  finish: { key: 'firstRun.finish', icon: Library },
}
function act(a: FootAction) {
  switch (a) {
    case 'next':
    case 'skip':
    case 'finish':
      return next()
    case 'skipShow':
      return skipShow()
    case 'pick':
    case 'pickOther':
      return void adding.addFolder()
  }
}
/** The High first where the foot stacks (the phone, on its side), last on a computer (at the
 * foot's end, a01-105). */
const foot = computed(() => {
  const { main, low } = footActions(step.value, context.value)
  const high = { action: main, emphasis: ButtonEmphasis.High, ...ACTIONS[main] }
  const rest = low ? [{ action: low, emphasis: ButtonEmphasis.Low, ...ACTIONS[low] }] : []
  return form.value === OnbForm.Desktop ? [...rest, high] : [high, ...rest]
})
const picking = (a: FootAction) =>
  (a === 'pick' || a === 'pickOther') && adding.busy.value?.kind === 'folder'

// ---- Navigation ----
const root = ref<HTMLElement | null>(null)
useNavScope(root, {
  autofocus: true,
  escape: true,
  back: () => {
    if (step.value !== Step.Controller) back()
  },
})
/** Each step (and the first one after the splash) focuses its High. */
watch([splash, step], async () => {
  await nextTick()
  if (root.value) focusInitial(root.value)
})

language.load().catch(failWith)
</script>

<template>
  <div ref="root" class="fixed inset-0 isolate overflow-hidden bg-bg font-sans text-ink">
    <div class="absolute top-(--safe-t) right-(--safe-r) bottom-0 left-(--safe-l)">
      <Splash v-if="splash" :form="uiMode.tv ? SplashForm.Tv : form" @done="splashDone" />
      <OnboardingLayout
        v-else
        :form
        :scene
        :step="number"
        :steps-label="progressLabel"
        :labelledby="titleId"
        :words
        :covers
        :done="languageOpen"
      >
        <template v-if="step !== Step.Welcome" #back>
          <AppBarBack v-if="form !== OnbForm.Desktop" @back="back" />
          <Button v-else :emphasis="ButtonEmphasis.Low" :icon="ChevronLeft" @click="back">
            {{ t('firstRun.back') }}
          </Button>
        </template>
        <template v-if="step === Step.Welcome" #corner>
          <LanguageMenu
            v-model:open="languageOpen"
            :lang="language.lang.value"
            :options="language.options.value"
            :shown="language.shown.value"
            :chosen="language.chosen.value"
            @choose="language.choose"
          />
        </template>

        <ShowStep v-if="isShowStep(step)" :step :title-id="titleId" :touch />
        <OnbHead v-else :title-id="titleId" :title="t(SETUP_TITLE[step])" />

        <template #foot>
          <Button
            v-for="(b, i) in foot"
            :key="i"
            :emphasis="b.emphasis"
            :icon="b.icon"
            :block="form === OnbForm.Phone"
            :busy="picking(b.action)"
            :data-nav-initial="b.emphasis === ButtonEmphasis.High ? '' : undefined"
            @click="act(b.action)"
          >
            {{ t(b.key) }}
          </Button>
        </template>
      </OnboardingLayout>
    </div>
  </div>
</template>
