<script setup lang="ts">
// First run (Trello #35; redesign: Screens r01-s01 … s06, «Ridisegno 14»): four steps, shown once
// per device (App.vue asks `emu.firstRun.show`), drawn as the Scene: «Passo N di M» and the step's
// `display` title, the cover haze behind on a computer and in TV, the High flat.
// - S01 Welcome: the language. No «Indietro».
// - S02 Games: the library folders with the scan in the same step.
// - S04 Controller: only while a controller is connected (the steps come from Rust,
//   `first_run::steps`); A/B layout and the TesterCard. The only step with «Salta».
// - S06 Ready: game count, covers, optional imports, the quick menu hint.
// On a computer (and the phone on its side, and TV: composed, no frame) the step and its actions
// are one column of 600, centred; on the phone upright the actions keep the bottom of the screen
// and the step scrolls above them.
// Controller: one nav scope; B goes back (not on S01, and not on S04, where B is a button to
// try). Esc is that same `back` on the keyboard (nav.ts `escape`), so it stays on S04 too.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { emu, type PadInfo } from '@/emu'
import { report } from '@/lib/errors'
import { useErrorSink } from '@/composables/useToasts'
import { focusInitial, useNavScope } from '@/nav'
import { useFirstRunSteps } from './useFirstRunSteps'
import { useListeners } from '@/composables/useListeners'
import { onSettingsChanged } from '@/composables/useSettingsChanged'
import { useLanguageChoice } from './useLanguageChoice'
import { usePadTester } from './usePadTester'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useFirstRunImports } from './useFirstRunImports'
import ControllerStep from './ControllerStep.vue'
import FirstRunFooter from './FirstRunFooter.vue'
import GamesStep from './GamesStep.vue'
import ReadyStep from './ReadyStep.vue'
import WelcomeStep from './WelcomeStep.vue'

const emit = defineEmits<{ done: [] }>()
const { t } = useI18n()
const failWith = useErrorSink()
const titleId = useId()

const pads = ref<PadInfo[]>([])
const { steps, stepsKnown, step, index, mainKey, refresh, next, back } = useFirstRunSteps(pads, {
  error: failWith,
  done: () => emit('done'),
})
const { phone } = useDeviceLayout()
const language = useLanguageChoice(failWith)
const tester = usePadTester(pads, () => step.value === 'controller', failWith)
const { imports, busy, running, pickFolder, importAll } = useFirstRunImports(failWith)

const footer = computed(() => ({
  phone: phone.value,
  canGoBack: index.value > 0,
  skippable: step.value === 'controller',
  mainLabel: t(mainKey.value),
  last: index.value === steps.value.length - 1,
}))

// ---- Navigation ----
const root = ref<HTMLElement | null>(null)
useNavScope(root, {
  autofocus: true,
  escape: true,
  back: () => {
    if (step.value !== 'controller') back()
  },
})
/** Each step focuses its own first element (`data-nav-initial`), else the main button. */
watch(step, async () => {
  await nextTick()
  if (root.value) focusInitial(root.value)
})
watch(step, s => tester.listen(s === 'controller'))
watch(pads, () => void refresh())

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
  if (step.value === 'controller') report(emu.controls.watch(false))
})
</script>

<template>
  <div
    ref="root"
    class="fixed inset-0 isolate flex flex-col overflow-hidden bg-bg pt-(--safe-t) pr-(--safe-r) pl-(--safe-l) font-sans text-ink"
    :class="!phone && 'pb-(--safe-b)'"
  >
    <div
      data-slot="ed-haze"
      aria-hidden="true"
      class="pointer-events-none absolute inset-0 z-haze haze touch:hidden"
    />
    <!-- The bottom inset is paid once: on the phone by the footer under the page (so the page
         keeps only the touch page's 12), elsewhere by the root. -->
    <main
      data-slot="ed-page"
      :aria-labelledby="titleId"
      class="flex min-h-0 w-full flex-1 flex-col overflow-auto scroll-py-12"
      :class="
        phone
          ? 'px-(--d-page-x) pt-(--d-page-top) pb-3'
          : 'items-center px-(--d-scene-px) py-(--d-scene-py)'
      "
    >
      <div
        class="flex flex-col gap-(--d-scene-gap)"
        :class="[
          phone ? 'w-full' : 'my-auto w-(--d-scene-w) max-w-full',
          phone && step === 'welcome' && 'my-auto',
        ]"
      >
        <!-- Hidden until Rust told the steps, so it never says «di 3» and then «di 4». -->
        <p
          data-slot="ed-hero__console"
          class="m-0 text-(length:--d-subhead-fs) leading-(--d-subhead-lh) font-medium text-ink-muted"
          :class="!stepsKnown && 'invisible'"
        >
          {{ t('firstRun.stepOf', { n: index + 1, total: steps.length }) }}
        </p>
        <h1
          :id="titleId"
          data-slot="ed-hero__title"
          class="m-0 max-w-(--hero-title-max) text-display text-balance touch:text-(length:--text-title-touch) touch:leading-(--text-title-touch--line-height) touch:tracking-hero-touch tv:text-display-tv"
        >
          {{ t(`firstRun.${step}.title`) }}
        </h1>
        <WelcomeStep
          v-if="step === 'welcome'"
          :phone="phone"
          :lang="language.lang.value"
          :lang-options="language.options.value"
          @lang="language.choose"
        />
        <GamesStep v-else-if="step === 'games'" :phone="phone" />
        <ControllerStep
          v-else-if="step === 'controller' && tester.pad.value"
          :pad="tester.pad.value"
          :ab="tester.ab.value"
          :held="tester.held.value"
          :last="tester.last.value"
          @ab="tester.setAb"
        />
        <ReadyStep
          v-else-if="step === 'ready'"
          :phone="phone"
          :imports="imports"
          :busy="busy"
          :running="running"
          @pick="pickFolder"
          @import="importAll"
        />
        <FirstRunFooter v-if="!phone" v-bind="footer" @next="next" @back="back" />
      </div>
    </main>
    <FirstRunFooter v-if="phone" v-bind="footer" @next="next" @back="back" />
  </div>
</template>
