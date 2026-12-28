<script setup lang="ts">
// The game's closing (DS.md §4 «chiusura del gioco», G14): Domì puts the game away, its beam taking
// the cover back pixel by pixel as the real steps go. The package's scene (`ed-close`, its repeated
// parts in openScene.ts, generated), the first child of the screen's `section.ed-hero.ed-hero--center`
// (its title and Progress are the screen's). game-open.css, loaded here.
//
// - `state`: Step1 (the automatic slot), Step2 and Slow (the game's own save), Done (saved, a small
//   party), Error (the unsaved pixels fall grey, Domì puzzled). Each change plays only the new
//   group's exit; the scene never ends by itself.
// - `src`: the cover's picture, cut into the pixels (none: the game's colour, `--cover-1` from the
//   screen's style).
// - `still`: the scene stopped on the state's whole pose (as «Riduci le animazioni»).
import './game-open.css'
import { computed } from 'vue'
import { CLOSE_CRUMBS, CLOSE_PIXELS, CLOSE_SPARKS } from './openScene'
import { CloseState, ED_CLOSE, ED_STILL, cssImage, stateClass } from './variants'

const props = withDefaults(defineProps<{ state?: CloseState; src?: string; still?: boolean }>(), {
  state: CloseState.Step1,
})
const sceneClass = computed(() => [ED_CLOSE, stateClass(props.state), props.still && ED_STILL])
const image = computed(() => ({ '--ed-close-img': cssImage(props.src) }))
</script>

<template>
  <div data-slot="ed-close" :class="sceneClass" :style="image" aria-hidden="true">
    <span class="ed-close__light"></span>
    <span class="ed-close__glow"></span>
    <span class="ed-close__ring"></span>
    <span class="ed-close__ring"></span>
    <span class="ed-close__floor"></span>
    <span class="ed-close__slot"></span>
    <span class="ed-close__mascot"
      ><span class="ed-close__beam"></span><span class="ed-close__eyes"></span
    ></span>
    <i v-for="(s, i) in CLOSE_CRUMBS" :key="'c' + i" class="ed-close__crumb" :style="s"></i>
    <i v-for="(s, i) in CLOSE_SPARKS" :key="'s' + i" class="ed-close__spark" :style="s"></i>
    <span class="ed-close__px">
      <i v-for="([g, s], i) in CLOSE_PIXELS" :key="i" :data-g="g" :style="s"></i>
    </span>
  </div>
</template>
