<script setup lang="ts">
// Domì, the mascot (DS.md §4 «Domi», illustrazioni/Domi.md): the package's markup as it is, the
// look in its classes (domi.css draws and moves it). Only in the splash, the first run, the empty
// states, the games search and the game's opening and closing: never over the game, in a Dialog or
// in an error. One animated scene per screen: a screen quiets the others with `still`. Always
// `aria-hidden`: the words beside it say what is going on.
//
// - `size`: its width in px (`--ed-domi-w`, never %); under 80 the console's mark goes.
// - `action`, `then`, `last`: up to three actions in a row; `expression`; `still`.
// - The optional parts: `shadow` (on by default), `halo` (the dome's arcs), `beam` (the light
//   from its screen), `zz` (asleep); the `held` slot: what it holds over its head (`catch`).
// - The scene moves the root (`style` falls through): Domì itself never animates its root.
import { computed } from 'vue'
import { domiClass } from './domi'
import type { DomiAction, DomiExpression } from './variants'

const props = withDefaults(
  defineProps<{
    size?: number
    action?: DomiAction
    then?: DomiAction
    last?: DomiAction
    expression?: DomiExpression
    still?: boolean
    plain?: boolean
    shadow?: boolean
    halo?: boolean
    beam?: boolean
    zz?: boolean
  }>(),
  { shadow: true },
)

const classes = computed(() => domiClass(props))
const width = computed(() =>
  props.size === undefined ? undefined : { '--ed-domi-w': `${props.size}px` },
)
</script>

<template>
  <span data-slot="ed-domi" :class="classes" :style="width" aria-hidden="true">
    <span v-if="halo" class="ed-domi__halo"><i></i><i></i></span>
    <i v-if="shadow" class="ed-domi__shadow"></i>
    <span class="ed-domi__clip">
      <span class="ed-domi__fig">
        <i class="ed-domi__arm-l"></i>
        <i class="ed-domi__arm-r"></i>
        <i class="ed-domi__body"></i>
        <span class="ed-domi__turn">
          <i class="ed-domi__keys"></i>
          <span class="ed-domi__face">
            <span class="ed-domi__look">
              <i class="ed-domi__eye-l"></i>
              <i class="ed-domi__eye-r"></i>
            </span>
          </span>
        </span>
        <i v-if="beam" class="ed-domi__beam"></i>
        <span v-if="$slots.held" class="ed-domi__held"><slot name="held" /></span>
      </span>
    </span>
    <i v-if="zz" class="ed-domi__zz"></i>
  </span>
</template>
