<script setup lang="ts">
// The first run (SCHERMATE.md «01 · Primo avvio», riferimento/ds/Onboarding.md; frames a01-100 …
// a01-153), shown once per device (App.vue asks `emu.firstRun.show`):
// - the splash (`ed-splash`: Domì waking up, over index.html's Domì asleep, which leaves under it);
//   in TV it is all there is, then the library (the first run is recorded as done); at its end
//   Android's system bars take the theme's ground (`splashGone`, lib/theme.ts);
// - the presentation: the welcome (the language in the corner), «I tuoi giochi», «Salvataggi»,
//   «In gioco», with «Salta la presentazione» but on the last one;
// - the setup: «Passo 1 di 3» the game folders, 2 the controller, 3 the saves of another emulator
//   (only with games in the library: they are matched to them), then «Tutto pronto».
// Drawn by the design system's OnboardingLayout (the scene of each step and state, its progress);
// the layout follows the device: the phone upright, on its side, a computer.
// Controller: one nav scope; B and Esc go back (not on the controller step, where B is a button to
// try), the first focus on the step's High.
import type { Component } from 'vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { ArrowRight, ChevronLeft, FolderOpen, Library, SkipForward } from '@lucide/vue'
import { useI18n, type MessageKey } from '@/i18n/typed'
import { emu, type PadInfo } from '@/emu'
import { report } from '@/lib/errors'
import { useErrorSink } from '@/composables/useToasts'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useAddGames } from '@/composables/useAddGames'
import { useListeners } from '@/composables/useListeners'
import { onSettingsChanged } from '@/composables/useSettingsChanged'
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
import { splashGone } from '@/lib/theme'
import ControllerStep from './ControllerStep.vue'
import FoldersStep from './FoldersStep.vue'
import LanguageMenu from './LanguageMenu.vue'
import ReadyStep from './ReadyStep.vue'
import SavesStep from './SavesStep.vue'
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
  type StepContext,
} from './steps'
import { useFirstRunImports } from './useFirstRunImports'
import { useFirstRunSteps } from './useFirstRunSteps'
import { useLanguageChoice } from './useLanguageChoice'
import { usePadTester } from './usePadTester'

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
// The library lists a search's games only when it ends: a search running may still bring some, so
// the saves step stays on the way meanwhile (its imports wait for the end).
const { step, next, back, skipShow, finish } = useFirstRunSteps(
  () => games.value || library.scanning,
  {
    error: failWith,
    done: () => emit('done'),
  },
)
const language = useLanguageChoice(failWith)
const languageOpen = ref(false)
const adding = useAddGames()
const addingFolder = computed(() => adding.busy.value?.kind === 'folder')
const addingFiles = computed(() => adding.busy.value?.kind === 'files')
const pads = ref<PadInfo[]>([])
const tester = usePadTester(pads, () => step.value === Step.Controller, failWith)
const imports = useFirstRunImports(failWith)

// ---- The splash ----
const splash = ref(true)
/** The splash is over: in TV the first run is the splash alone, then the library. */
function splashDone() {
  splashGone()
  if (uiMode.tv) void finish()
  else splash.value = false
}

// ---- The step and its state ----
const context = computed<StepContext>(() => ({
  folders: foldersState(library),
  pad: tester.pad.value !== null,
  tried: tester.last.value !== undefined,
  imported: imports.any.value,
  games: games.value,
}))
const scene = computed(() => stepScene(step.value, context.value))
const number = computed(() => stepNumber(step.value))
const progressLabel = computed(() =>
  isShowStep(step.value) ? t('firstRun.showOf', { n: number.value, total: 4 }) : undefined,
)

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
const covers = computed(() => readyCovers(library.games).map(g => coverOf(g).src ?? ''))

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
const picking = (a: FootAction) => (a === 'pick' || a === 'pickOther') && addingFolder.value

// ---- Navigation ----
const root = ref<HTMLElement | null>(null)
useNavScope(root, {
  autofocus: true,
  escape: true,
  // With a controller on the controller step, B is a button to try: it does not go back. With
  // none, B and Esc go back as everywhere.
  back: () => {
    if (step.value !== Step.Controller || !tester.pad.value) back()
  },
})
/** Each step (and the first one after the splash) focuses its first element: the High, or the
 * chosen A/B card. */
watch([splash, step], async () => {
  await nextTick()
  if (root.value) focusInitial(root.value)
})
/** Step 1 changed state (a folder removed, the search over) and took the focused element with it:
 * the focus goes to the step's first element. */
watch(
  () => context.value.folders,
  async () => {
    await nextTick()
    if (root.value && document.activeElement === document.body) focusInitial(root.value)
  },
  { flush: 'post' },
)
// The button test listens while the controller step is on screen (Rust sends the pad states only
// then).
watch(step, s => tester.listen(s === Step.Controller))
// A controller connected while the step is on: its remap read, so the test names what each key does.
// Connected or gone, the page changes under the focus (the A/B cards come or go): the focus goes to
// the page's first control, the chosen card, so the first A tries the controller instead of
// pressing a «Continua» that skips the step, and a disconnection never leaves it on <body>.
watch(
  () => tester.pad.value?.id,
  async () => {
    if (step.value !== Step.Controller) return
    void tester.load()
    await nextTick()
    if (root.value) focusInitial(root.value)
  },
)

// ---- Lifecycle ----
const listeners = useListeners()
onMounted(async () => {
  try {
    await language.load()
    pads.value = await emu.controls.pads()
  } catch (e) {
    failWith(e)
  }
  await listeners.add(
    emu.onGamepadConnected(p => {
      if (!pads.value.some(x => x.id === p.id)) pads.value = [...pads.value, p]
    }),
    emu.onGamepadDisconnected(p => {
      pads.value = pads.value.filter(x => x.id !== p.id)
    }),
    emu.controls.onPadState(tester.onPadState),
    onSettingsChanged(['pad.ab', 'pad.remap'], () => void tester.load()),
  )
})
onBeforeUnmount(() => {
  if (step.value === Step.Controller) report(emu.controls.watch(false))
})
</script>

<template>
  <div ref="root" class="fixed inset-0 isolate overflow-hidden bg-bg font-sans text-ink">
    <!-- The splash covers the whole window, under the system bars too: its graphite never leaves
         the insets as bands of the theme's background. -->
    <Splash v-if="splash" :form="uiMode.tv ? SplashForm.Tv : form" @done="splashDone" />
    <div v-else class="absolute top-(--safe-t) right-(--safe-r) bottom-0 left-(--safe-l)">
      <OnboardingLayout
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
        <FoldersStep
          v-else-if="step === Step.Folders"
          :title-id="titleId"
          :state="context.folders"
          :touch
          :adding="addingFolder"
          :adding-files="addingFiles"
          @add="adding.addFolder"
          @add-files="adding.addFiles"
        />
        <ControllerStep
          v-else-if="step === Step.Controller"
          :title-id="titleId"
          :touch
          :pad="tester.pad.value"
          :ab="tester.ab.value"
          :held="tester.held.value"
          :last="tester.last.value"
          :testing="tester.testing.value"
          @ab="tester.setAb"
          @test-start="tester.startTest"
          @test-stop="tester.stopTest"
        />
        <SavesStep
          v-else-if="step === Step.Saves"
          :title-id="titleId"
          :touch
          :imported="imports.imported.value"
          :running="imports.running.value"
          :last="imports.last.value"
          :done="imports.any.value"
          :scanning="library.scanning"
          @pick="imports.pick"
        />
        <ReadyStep v-else :title-id="titleId" :touch />

        <!-- Keyed by emphasis: the High stays the same element (and keeps the focus) while its
             words change with the step's state. -->
        <template #foot>
          <Button
            v-for="b in foot"
            :key="b.emphasis"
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
