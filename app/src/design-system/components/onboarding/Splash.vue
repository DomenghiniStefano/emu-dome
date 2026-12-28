<script setup lang="ts">
// The splash (DS.md §4 «Onboarding», `ed-splash`) on the shell's graphite in every theme: the mark,
// «Domì spento», wakes up and becomes Domì (brand/domiWakeMount.ts), then the glow, arcs, pixels
// and lettering of the package's markup (onbScenes.ts, generated) start as he jumps. Named
// «EmuDome» as an image. Emits `done` once Domì is awake and the splash has been seen for 1.8 s
// (the app then shows the first run or the library): the awakening's 5 s, or those 1.8 s with
// «Riduci le animazioni», where he is awake from the start. onboarding.css, loaded here.
import './onboarding.css'
import { onBeforeUnmount, onMounted, useId, useTemplateRef } from 'vue'
import { wakeSplash } from '@/design-system/brand/domiWakeMount'
import { SPLASH } from './onbScenes'
import { BRAND, ED_SPLASH, SPLASH_MIN_MS, SplashForm } from './variants'

const props = withDefaults(defineProps<{ form?: SplashForm }>(), { form: SplashForm.Phone })
const emit = defineEmits<{ done: [] }>()
const id = useId()
const splash = useTemplateRef<HTMLElement>('splash')
const still = () => document.documentElement.dataset.motion === 'reduce'
let timer: ReturnType<typeof setTimeout> | undefined
let stop: (() => void) | undefined
onMounted(() => {
  let waiting = 2
  const one = () => {
    if (--waiting === 0) emit('done')
  }
  timer = setTimeout(one, SPLASH_MIN_MS)
  stop = wakeSplash(splash.value!, `ed-splash-${id}`, still, one)
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  stop?.()
})
</script>

<template>
  <div
    ref="splash"
    data-slot="ed-splash"
    :class="[ED_SPLASH, `${ED_SPLASH}--${props.form}`]"
    role="img"
    :aria-label="BRAND"
    v-html="SPLASH"
  ></div>
</template>
