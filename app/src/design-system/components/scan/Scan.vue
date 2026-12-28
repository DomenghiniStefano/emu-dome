<script setup lang="ts">
// The games search in progress (DS.md §4 «EmptyState», `ed-scan`): a belt of files runs over Domì,
// the games among them turn into cartridges. In place of the progress banner in the empty library.
// The stage is the package's markup (scanStage.ts, generated), drawn and moved by scan.css, loaded
// here so it stays out of the startup CSS.
//
// - `title` («Ricerca in corso») and the `text` slot (the folder, its name in `<b>`): the screen's
//   words. Without them only the stage is drawn (the first run puts its words elsewhere).
// - default slot: the screen's Progress in its Count form (ProgressForm.Count, indeterminate):
//   `label` names the bar, `detail` the count (scan.css counts it up with the carts).
// - `framed`: the dashed edge of the library's drop area, on the computer.
// - `still`: another scene on the screen is moving; «Riduci le animazioni» stops it by itself.
import './scan.css'
import { computed } from 'vue'
import { SCAN_STAGE } from './scanStage'
import { ED_SCAN, ED_SCAN_FRAMED, ED_SCAN_STILL, ED_SCAN_TEXT, ED_SCAN_TITLE } from './variants'

const props = defineProps<{ title?: string; framed?: boolean; still?: boolean }>()
const classes = computed(() => [
  ED_SCAN,
  props.framed && ED_SCAN_FRAMED,
  props.still && ED_SCAN_STILL,
])
</script>

<template>
  <div data-slot="ed-scan" :class="classes" :role="title ? 'status' : undefined">
    <!-- The package's static markup, generated from its files: no user data in it. -->
    <!-- eslint-disable-next-line vue/no-v-html -->
    <div class="ed-scan__stage" aria-hidden="true" v-html="SCAN_STAGE"></div>
    <h2 v-if="title" :class="ED_SCAN_TITLE">{{ title }}</h2>
    <p v-if="$slots.text" :class="ED_SCAN_TEXT"><slot name="text" /></p>
    <slot />
  </div>
</template>
