<script setup lang="ts">
// The first run's page (DS.md §4 «Onboarding»): `ed-onb` in its three layouts, the package's order
// of parts for each (phone: bar, scene and text, foot; landscape: bar, scene, text and foot;
// computer: the haze, text and foot on the left, the scene on the right), its scene
// (OnboardingScene) and its progress, the screen's words in the slots.
//
// - `scene`: a presentation scene (`ed-onb--show`, 4 dots) or a setup one (`ed-onb--setup`, 3
//   segments, the root's `cs-pag cs-pag--<page>`); `step` of `steps` lights the progress (neutral,
//   never amber). `stepsLabel` names the dots («Presentazione, 2 di 4»); the segments are hidden,
//   the head says «Passo N di 3».
// - slots: `back` (the bar's Indietro; the computer's layout draws none, as the package), `corner` (the welcome's language), `default` (the body:
//   `ed-onb__head` with the title, the line, the note), `foot` (one High and at most a Low).
// - `labelledby`: the title's id, naming the main part.
// - `words`, `covers`, `done`, `still`, `sceneHeight` go to the scene. `sceneHeight` (px): the
//   phone's setup scene height, which the package sets per page to fill what the text leaves.
import './onboarding.css'
import { computed } from 'vue'
import OnboardingBar from './OnboardingBar.vue'
import OnboardingScene from './OnboardingScene.vue'
import { isShow, marks, onbClass } from './onboarding'
import { ED_ONB_BODY, ED_ONB_COL, ED_ONB_FOOT, ED_ONB_MAIN, ONB_HAZE, OnbForm } from './variants'
import type { OnbScene, OnbWords } from './variants'

const props = withDefaults(
  defineProps<{
    form?: OnbForm
    scene: OnbScene
    step: number
    steps?: number
    stepsLabel?: string
    labelledby?: string
    words?: Partial<OnbWords>
    covers?: readonly string[]
    done?: boolean
    still?: boolean
    sceneHeight?: number
  }>(),
  { form: OnbForm.Phone },
)

const show = computed(() => isShow(props.scene))
const count = computed(() => props.steps ?? (show.value ? 4 : 3))
const progress = computed(() => marks(show.value, props.step, count.value))
const sceneProps = computed(() => ({
  scene: props.scene,
  form: props.form,
  words: props.words,
  covers: props.covers,
  done: props.done,
  still: props.still,
  style: props.sceneHeight === undefined ? undefined : { '--ed-onb-h': `${props.sceneHeight}px` },
}))
</script>

<template>
  <div data-slot="ed-onb" :class="onbClass(form, scene)">
    <template v-if="form === OnbForm.Phone">
      <OnboardingBar :show :marks="progress" :label="stepsLabel" grid>
        <template v-if="$slots.back" #back><slot name="back" /></template>
        <template v-if="$slots.corner" #corner><slot name="corner" /></template>
      </OnboardingBar>
      <main :class="ED_ONB_MAIN" :aria-labelledby="labelledby">
        <OnboardingScene v-bind="sceneProps" />
        <div :class="ED_ONB_BODY"><slot /></div>
      </main>
      <div :class="ED_ONB_FOOT"><slot name="foot" /></div>
    </template>
    <template v-else-if="form === OnbForm.Landscape">
      <OnboardingBar :show :marks="progress" :label="stepsLabel" grid>
        <template v-if="$slots.back" #back><slot name="back" /></template>
        <template v-if="$slots.corner" #corner><slot name="corner" /></template>
      </OnboardingBar>
      <OnboardingScene v-bind="sceneProps" />
      <div :class="ED_ONB_COL">
        <main :class="ED_ONB_MAIN" :aria-labelledby="labelledby">
          <div :class="ED_ONB_BODY"><slot /></div>
        </main>
        <div :class="ED_ONB_FOOT"><slot name="foot" /></div>
      </div>
    </template>
    <template v-else>
      <div data-slot="ed-haze" :class="ONB_HAZE" aria-hidden="true" />
      <div :class="ED_ONB_COL">
        <OnboardingBar :show :marks="progress" :label="stepsLabel">
          <template v-if="$slots.corner" #corner><slot name="corner" /></template>
        </OnboardingBar>
        <main :class="ED_ONB_MAIN" :aria-labelledby="labelledby">
          <div :class="ED_ONB_BODY"><slot /></div>
        </main>
        <div :class="ED_ONB_FOOT"><slot name="foot" /></div>
      </div>
      <OnboardingScene v-bind="sceneProps" />
    </template>
  </div>
</template>
