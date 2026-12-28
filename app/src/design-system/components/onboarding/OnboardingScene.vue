<script setup lang="ts">
// One scene of the first run (DS.md §4 «Onboarding»): the package's markup for the layout
// (onbScenes.ts, generated from schermate/html a01), the screen's words and covers put in, inside
// `ed-onb__scene`. Always `aria-hidden`: the title and the line beside it say it all. The scenes
// play twice and stop on a pose; `still` (or «Riduci le animazioni») stops them on it at once.
// The search is Scan's stage (`cs-scan`). OnboardingLayout places it.
import { computed, ref, watch } from 'vue'
import { Scan } from '@/design-system/components/scan'
import { SETUP_SCENES, SHOW_SCENES } from './onbScenes'
import { fillScene, isShow } from './onboarding'
import { ED_ONB_SCENE, ED_SCAN_IN_ONB, OnbForm, SetupScene } from './variants'
import type { OnbScene, OnbWords } from './variants'

const props = withDefaults(
  defineProps<{
    scene: OnbScene
    form?: OnbForm
    words?: Partial<OnbWords>
    /** The pictures of the scene's cartridges and covers, in its order (the found games'). */
    covers?: readonly string[]
    /** The welcome with the language sheet open: its act over. */
    done?: boolean
    still?: boolean
  }>(),
  { form: OnbForm.Phone },
)

// Once its act was over it stays over: the markup is one string, and taking `is-done` off again
// (the language sheet closing) would draw it anew and play the welcome a second time.
const over = ref(false)
watch(
  () => props.scene,
  () => (over.value = false),
)
watch(
  () => props.done,
  done => done && (over.value = true),
  { immediate: true },
)

const html = computed(() => {
  if (props.scene === SetupScene.Search) return ''
  const forms = isShow(props.scene) ? SHOW_SCENES[props.scene] : SETUP_SCENES[props.scene]
  // A layout the package did not draw for this scene takes the phone's.
  let out = fillScene(forms[props.form] ?? forms[OnbForm.Phone] ?? '', props)
  if (over.value) out = out.replace('ed-onb-welcome"', 'ed-onb-welcome is-done"')
  if (props.still) out = out.replace('class="cs ', 'class="cs is-still ')
  return out
})
// The controller page waiting for a pad: the scene answers a tap (`is-live`, the package's).
const live = computed(() => props.scene === SetupScene.PadWaiting)
</script>

<template>
  <div
    v-if="scene === SetupScene.Search"
    data-slot="ed-onb__scene"
    :class="[ED_ONB_SCENE, still && 'is-still']"
    aria-hidden="true"
  >
    <Scan :class="ED_SCAN_IN_ONB" :still="still" />
  </div>
  <div
    v-else
    data-slot="ed-onb__scene"
    :class="[ED_ONB_SCENE, live && 'is-live', still && 'is-still']"
    aria-hidden="true"
    v-html="html"
  ></div>
</template>
