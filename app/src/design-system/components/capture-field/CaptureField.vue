<script setup lang="ts">
// Assigns a key by pressing it (Kit «CaptureField»): the key table, the shortcuts. Drawn only: the
// screen that uses it listens for the key (lib/controls.ts `useCapture`) and gives the states.
// A press (or A) emits `start`; while `listening` it shows «Premi un tasto» («Premi un pulsante» with `controller`) and the seconds left
// (`countdown`), and Esc emits `cancel` (on the controller Home cancels, in the screen's listener,
// since B can be assigned too). The assigned key in the slot, as a Kbd (key, face or shoulder),
// else «Nessun tasto» (both the design system's own texts, `useDsTexts`). `conflict`: the `warning`
// edge; the warning under it is Field's `warning`. Listening or in conflict, the state's edge holds
// over the hover and the focus (`data-state` says which).
// Named by its Field's label through `labelledby`. The seconds are hidden from a screen reader: the
// screen announces the listening once (BindingRow).
import type { HTMLAttributes } from 'vue'
import { computed } from 'vue'
import { cn } from '@/design-system/lib/cn'
import { useDsTexts } from '@/design-system/lib/texts'
import { CAPTURE_COUNT, CAPTURE_HINT, CaptureState, captureVariants } from './variants'

const props = defineProps<{
  listening?: boolean
  countdown?: number
  conflict?: boolean
  /** Listening on a controller: «Premi un pulsante». */
  controller?: boolean
  labelledby?: string
  /** The width its container gives it (a BindingRow's key column). */
  class?: HTMLAttributes['class']
}>()
const emit = defineEmits<{ start: []; cancel: [] }>()
const texts = useDsTexts()
const state = computed(() =>
  props.listening
    ? CaptureState.Listening
    : props.conflict
      ? CaptureState.Conflict
      : CaptureState.Idle,
)

function onKey(e: KeyboardEvent, listening: boolean) {
  if (!listening || e.key !== 'Escape') return
  e.preventDefault()
  e.stopPropagation()
  emit('cancel')
}
</script>

<template>
  <button
    type="button"
    data-slot="ed-capture"
    data-ring
    :aria-labelledby="labelledby"
    :data-state="state"
    :class="cn(captureVariants({ state }), props.class)"
    @click="emit('start')"
    @keydown="onKey($event, listening)"
  >
    <template v-if="listening">
      <span>{{ controller ? texts.captureListeningPad : texts.captureListening }}</span>
      <span
        v-if="countdown !== undefined"
        data-slot="ed-capture__count"
        :class="CAPTURE_COUNT"
        aria-hidden="true"
      >
        {{ countdown }}
      </span>
    </template>
    <slot v-else-if="$slots.default" />
    <span v-else data-slot="ed-capture__hint" :class="CAPTURE_HINT">{{ texts.captureEmpty }}</span>
  </button>
</template>
