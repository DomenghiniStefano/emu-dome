<script setup lang="ts">
// The splash (DS.md §4 «Onboarding», `ed-splash`) on the shell's graphite in every theme: the mark,
// «Domì spento», wakes up and becomes Domì (brand/domiWakeMount.ts), then the glow, arcs, pixels
// and lettering of the package's markup (onbScenes.ts, generated) start as he jumps. Named
// «EmuDome» as an image. Emits `done` when the awakening ends (the app then shows the first run or
// the library); with «Riduci le animazioni» he is already awake and it ends sooner.
// onboarding.css, loaded here.
import './onboarding.css'
import { onBeforeUnmount, onMounted, useId, useTemplateRef } from 'vue'
import { wakeSplash } from '@/design-system/brand/domiWakeMount'
import { SPLASH } from './onbScenes'
import { BRAND, ED_SPLASH, SPLASH_MS, SPLASH_STILL_MS, SplashForm } from './variants'

const props = withDefaults(defineProps<{ form?: SplashForm }>(), { form: SplashForm.Phone })
const emit = defineEmits<{ done: [] }>()
const id = useId()
const splash = useTemplateRef<HTMLElement>('splash')
const still = () => document.documentElement.dataset.motion === 'reduce'
let timer: ReturnType<typeof setTimeout> | undefined
let stop: (() => void) | undefined
onMounted(() => {
  stop = wakeSplash(splash.value!, `ed-splash-${id}`, still)
  timer = setTimeout(() => emit('done'), still() ? SPLASH_STILL_MS : SPLASH_MS)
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
