<script setup lang="ts">
// The first run (DS.md §4 «Onboarding»; schermate a01-100 … a01-153): the splash, then every scene
// in the layout picked (phone, its side, computer), the words put in as the screen will. One scene
// moves at a time; the Kit's own buttons pick it.
import { ref } from 'vue'
import { ChevronLeft, Globe } from '@lucide/vue'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import {
  OnbForm,
  OnboardingLayout,
  SetupScene,
  ShowScene,
  Splash,
  SplashForm,
} from '@/design-system/components/onboarding'
import type { OnbScene } from '@/design-system/components/onboarding'

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const line = 'flex flex-wrap gap-2'
const cap = 'mt-1 font-mono text-caption text-ink-faint'
const frames: Record<OnbForm, string> = {
  [OnbForm.Phone]: 'relative w-xs aspect-[9/19.5] overflow-hidden rounded-lg',
  [OnbForm.Landscape]: 'relative w-4xl aspect-[19.5/9] overflow-hidden rounded-lg',
  [OnbForm.Desktop]: 'relative w-6xl aspect-video overflow-hidden rounded-lg',
}
const words = {
  library: 'Libreria',
  resumeFrom: 'Riparte da: Automatico',
  resume: 'Riprendi',
  auto: 'Automatico',
  every: 'Ogni 5 minuti',
  sharp: 'Pixel netti',
  lcd: 'LCD morbido',
  crt: 'CRT morbido',
  speed: 'Velocità',
  normal: 'Normale',
  fast: 'Veloce',
}
const scenes: OnbScene[] = [...Object.values(ShowScene), ...Object.values(SetupScene)]
const forms = Object.values(OnbForm)
const scene = ref<OnbScene>(ShowScene.Welcome)
const form = ref<OnbForm>(OnbForm.Phone)
// Each scene's step: the presentation's dot, the setup's page (folders 1, controller 2, saves 3,
// ready past the last).
const STEP: Record<OnbScene, number> = {
  welcome: 1,
  find: 2,
  resume: 3,
  play: 4,
  empty: 1,
  search: 1,
  found: 1,
  none: 1,
  padWaiting: 2,
  padConnected: 2,
  padTest: 2,
  saves: 3,
  savesImported: 3,
  ready: 4,
  readyNoGames: 4,
}
const splashRun = ref(0)
// Indietro steps back through the list (none on the first scene).
const back = () => (scene.value = scenes[Math.max(0, scenes.indexOf(scene.value) - 1)]!)
</script>

<template>
  <section :class="block">
    <h3 :class="head">Splash (Domì si sveglia: 5 s, poi resta sveglio)</h3>
    <div :class="frames[OnbForm.Phone]">
      <Splash :key="splashRun" :form="SplashForm.Phone" />
    </div>
    <Button :emphasis="ButtonEmphasis.Low" @click="splashRun++">Di nuovo</Button>
    <span :class="cap">ed-splash--p (anche --l --d --t)</span>
  </section>

  <section :class="block">
    <h3 :class="head">Presentazione e configurazione</h3>
    <div :class="line">
      <Button
        v-for="f in forms"
        :key="f"
        :emphasis="f === form ? ButtonEmphasis.High : ButtonEmphasis.Low"
        @click="form = f"
        >ed-onb--{{ f }}</Button
      >
    </div>
    <div :class="line">
      <Button
        v-for="s in scenes"
        :key="s"
        :emphasis="s === scene ? ButtonEmphasis.Medium : ButtonEmphasis.Low"
        @click="scene = s"
        >{{ s }}</Button
      >
    </div>
    <div :class="frames[form]">
      <OnboardingLayout
        :key="scene + form"
        :form="form"
        :scene="scene"
        :step="STEP[scene]"
        steps-label="Presentazione"
        labelledby="kit-onb-title"
        :words="words"
      >
        <h1 id="kit-onb-title" class="m-0 text-title">{{ scene }}</h1>
        <template v-if="scene !== ShowScene.Welcome" #back>
          <Button :emphasis="ButtonEmphasis.Low" :icon="ChevronLeft" @click="back">Indietro</Button>
        </template>
        <template v-if="scene === ShowScene.Welcome" #corner>
          <Button
            :emphasis="ButtonEmphasis.Low"
            :size="ButtonSize.Small"
            :icon="Globe"
            @click="() => {}"
            >Italiano</Button
          >
        </template>
        <template #foot>
          <Button :emphasis="ButtonEmphasis.Low" @click="() => {}">Salta</Button>
          <Button :emphasis="ButtonEmphasis.High" @click="() => {}">Continua</Button>
        </template>
      </OnboardingLayout>
    </div>
    <span :class="cap"
      >Copertine non date: le cartucce restano del loro colore. Sul computer Indietro apre il piede
      (a01-121), la lingua sta nell’angolo in alto a destra</span
    >
  </section>
</template>
