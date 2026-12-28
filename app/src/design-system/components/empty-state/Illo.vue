<script setup lang="ts">
// An empty state's illustration (DS.md §4 «EmptyState»): Domì with the scene's object, a short
// act then a pause. The markup is the package's (illoScenes.ts, generated from
// illustrazioni/markup), drawn and moved by illo.css, loaded here so it stays out of the startup
// CSS. Quiet in the compact shape and at `sm`; still with `still` or «Riduci le animazioni». Always
// `aria-hidden`: the empty state's words say it.
import './illo.css'
import { computed } from 'vue'
import { ILLO_SCENES } from './illoScenes'
import { illoClass } from './variants'
import type { IlloScene, IlloSize } from './variants'

const props = defineProps<{ scene: IlloScene; size?: IlloSize; still?: boolean }>()
const classes = computed(() => illoClass(props.scene, props.size, props.still))
</script>

<template>
  <!-- The package's static markup, generated from its files: no user data in it. -->
  <!-- eslint-disable-next-line vue/no-v-html -->
  <div data-slot="ed-illo" :class="classes" aria-hidden="true" v-html="ILLO_SCENES[scene]"></div>
</template>
