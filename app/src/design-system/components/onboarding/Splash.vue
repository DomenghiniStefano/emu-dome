<script setup lang="ts">
// The splash (DS.md §4 «Onboarding», `ed-splash`): 1.8 s on the shell's graphite in every theme,
// the mark lighting up and turning into Domì (at the first run Domì stays and becomes the
// welcome's). The package's markup (onbScenes.ts, generated), its gradient's id made unique; named
// «EmuDome» as an image. Emits `done` after 1.8 s (the app then shows the first run or the
// library). onboarding.css, loaded here.
import './onboarding.css'
import { computed, onBeforeUnmount, onMounted, useId } from 'vue'
import { SPLASH } from './onbScenes'
import { fillScene } from './onboarding'
import { BRAND, ED_SPLASH, SPLASH_MS, SplashForm } from './variants'

const props = withDefaults(defineProps<{ form?: SplashForm }>(), { form: SplashForm.Phone })
const emit = defineEmits<{ done: [] }>()
const id = useId()
const html = computed(() => fillScene(SPLASH, { id: `ed-splash-${id}` }))
let timer: ReturnType<typeof setTimeout> | undefined
onMounted(() => (timer = setTimeout(() => emit('done'), SPLASH_MS)))
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div
    data-slot="ed-splash"
    :class="[ED_SPLASH, `${ED_SPLASH}--${props.form}`]"
    role="img"
    :aria-label="BRAND"
    v-html="html"
  ></div>
</template>
