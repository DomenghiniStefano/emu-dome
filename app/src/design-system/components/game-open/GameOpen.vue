<script setup lang="ts">
// The game's opening (DS.md §4 «GameOpen», G01, and G03 while the saves come down from Drive):
// Domì's beam builds the cover pixel by pixel, then dives into it. The package's scene (openScene.ts,
// generated, written around Domì) as the first child of `section.ed-launch.ed-launch--domi`, the console, the title and
// the foot (the screen's indeterminate Progress) after it. game-open.css, loaded here.
//
// - `state`: the screen changes only this. `Ready` shows only from 2.1 s after the mount: before,
//   the scene keeps its last state; `dived` is emitted when the dive has ended (at once when
//   still), so the screen goes to the game then.
// - `cover` slot: the game's GameCover (any size: the scene fills it); `src`, the same picture,
//   is cut into the pixels (none: the game's colour).
// - The cover colours (`--cover-1/-2/-3`) come from the screen's `style` on the root.
// - `still`: the scene stopped on the state's whole pose (as «Riduci le animazioni»).
import './game-open.css'
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { Domi } from '@/design-system/components/domi'
import { OPEN_CRUMBS, OPEN_PIXELS, OPEN_SPARKS, OPEN_TWINKLES } from './openScene'
import {
  DIVE_MS,
  ED_LAUNCH,
  ED_LAUNCH_CONSOLE,
  ED_LAUNCH_FOOT,
  ED_LAUNCH_LED,
  ED_LAUNCH_TITLE,
  ED_OPEN,
  ED_STILL,
  OpenState,
  READY_AFTER_MS,
  cssImage,
  stateClass,
} from './variants'

const props = withDefaults(
  defineProps<{
    title: string
    /** None while it is not known (a file, before the core names its console): no console line. */
    consoleName?: string
    state?: OpenState
    src?: string
    still?: boolean
  }>(),
  { state: OpenState.Start },
)
const emit = defineEmits<{ dived: [] }>()

const id = useId()
const gate = ref(false)
const before = ref<OpenState>(props.state === OpenState.Ready ? OpenState.Start : props.state)
watch(
  () => props.state,
  s => {
    if (s !== OpenState.Ready) before.value = s
  },
)
const shown = computed(() =>
  props.state === OpenState.Ready && !gate.value ? before.value : props.state,
)
const sceneClass = computed(() => [ED_OPEN, stateClass(shown.value), props.still && ED_STILL])
const image = computed(() => ({ '--ed-open-img': cssImage(props.src) }))

let timers: ReturnType<typeof setTimeout>[] = []
const reduced = () => document.documentElement.dataset.motion === 'reduce'
onMounted(() => timers.push(setTimeout(() => (gate.value = true), READY_AFTER_MS)))
// The dive: cancelled if the state leaves Ready before it ends (the opening cancelled, an error).
let dive: ReturnType<typeof setTimeout> | undefined
watch(shown, s => {
  clearTimeout(dive)
  dive = undefined
  if (s !== OpenState.Ready) return
  dive = setTimeout(() => emit('dived'), props.still || reduced() ? 0 : DIVE_MS)
})
onBeforeUnmount(() => {
  timers.forEach(clearTimeout)
  clearTimeout(dive)
  timers = []
})
</script>

<template>
  <section data-slot="ed-launch" :class="ED_LAUNCH" :aria-labelledby="id">
    <div data-slot="ed-open" :class="sceneClass" :style="image" aria-hidden="true">
      <span class="ed-open__light"></span>
      <span class="ed-open__glow"></span>
      <span class="ed-open__ring"></span>
      <span class="ed-open__ring"></span>
      <Domi beam />
      <i v-for="(s, i) in OPEN_CRUMBS" :key="'c' + i" class="ed-open__crumb" :style="s"></i>
      <i v-for="(s, i) in OPEN_SPARKS" :key="'s' + i" class="ed-open__spark" :style="s"></i>
      <span class="ed-open__cover">
        <span class="ed-open__slot"></span>
        <span class="ed-open__px">
          <i v-for="([q, s], i) in OPEN_PIXELS" :key="i" :data-q="q" :style="s"></i>
        </span>
        <span class="ed-open__art"><slot name="cover" /></span>
        <span class="ed-open__shine"></span>
        <i v-for="(s, i) in OPEN_TWINKLES" :key="'t' + i" class="ed-open__tw" :style="s"></i>
      </span>
    </div>
    <p v-if="consoleName" :class="ED_LAUNCH_CONSOLE">
      <span :class="ED_LAUNCH_LED" aria-hidden="true"></span>{{ consoleName }}
    </p>
    <h1 :id="id" :class="ED_LAUNCH_TITLE">{{ title }}</h1>
    <div v-if="$slots.default" :class="ED_LAUNCH_FOOT"><slot /></div>
  </section>
</template>
