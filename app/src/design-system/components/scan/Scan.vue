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
//
// A status only for words with no Progress: with one in the slot its count is the one live region,
// a status around it would say the count twice.
//
// Stopped while running, its animations go back to their start: scan.css only pauses them, and the
// still pose (the package's «t=0») is the one they hold before the first frame.
import './scan.css'
import { computed, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { SCAN_STAGE } from './scanStage'
import { ED_SCAN, ED_SCAN_FRAMED, ED_SCAN_STILL, ED_SCAN_TEXT, ED_SCAN_TITLE } from './variants'

const props = defineProps<{ title?: string; framed?: boolean; still?: boolean }>()
const classes = computed(() => [
  ED_SCAN,
  props.framed && ED_SCAN_FRAMED,
  props.still && ED_SCAN_STILL,
])

const root = useTemplateRef<HTMLElement>('root')
function rewind() {
  // `getAnimations` flushes the styles first, so the pause is already on; transitions are left.
  for (const animation of root.value?.getAnimations?.({ subtree: true }) ?? [])
    if ('animationName' in animation) animation.currentTime = 0
}
const motion = new MutationObserver(() => {
  if (document.documentElement.dataset.motion === 'reduce') rewind()
})
onMounted(() => motion.observe(document.documentElement, { attributeFilter: ['data-motion'] }))
onBeforeUnmount(() => motion.disconnect())
watch(
  () => props.still,
  still => still && rewind(),
  { flush: 'post' },
)
</script>

<template>
  <div
    ref="root"
    data-slot="ed-scan"
    :class="classes"
    :role="title && !$slots.default ? 'status' : undefined"
  >
    <!-- The package's static markup, generated from its files: no user data in it. -->
    <!-- eslint-disable-next-line vue/no-v-html -->
    <div class="ed-scan__stage" aria-hidden="true" v-html="SCAN_STAGE"></div>
    <h2 v-if="title" :class="ED_SCAN_TITLE">{{ title }}</h2>
    <p v-if="$slots.text" :class="ED_SCAN_TEXT"><slot name="text" /></p>
    <slot />
  </div>
</template>
