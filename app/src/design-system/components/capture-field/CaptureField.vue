<script setup lang="ts">
// Assigns a key by pressing it (Kit «CaptureField»): the key table, the shortcuts. Drawn only: the
// screen that uses it listens for the key (lib/controls.ts `useCapture`) and gives the states.
// A press (or A) emits `start`; while `listening` it shows `listeningText` and the seconds left
// (`countdown`), and Esc emits `cancel` (on the controller Home cancels, in the screen's listener,
// since B can be assigned too). The assigned key in the slot, as a Kbd (key, face or shoulder),
// else `emptyText`. `conflict`: the `warning` edge; the warning under it is Field's `warning`.
// Named by its Field's label through `labelledby`.
import { cn } from '@/design-system/lib/cn'
import {
  CAPTURE,
  CAPTURE_CONFLICT,
  CAPTURE_COUNT,
  CAPTURE_HINT,
  CAPTURE_LISTENING,
} from './variants'

defineProps<{
  listening?: boolean
  countdown?: number
  conflict?: boolean
  /** «Premi un tasto». */
  listeningText: string
  /** «Nessun tasto», shown when the slot is empty. */
  emptyText: string
  labelledby?: string
}>()
const emit = defineEmits<{ start: []; cancel: [] }>()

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
    data-slot="capture"
    data-ring
    :aria-labelledby="labelledby"
    :class="cn(CAPTURE, conflict && !listening && CAPTURE_CONFLICT, listening && CAPTURE_LISTENING)"
    @click="emit('start')"
    @keydown="onKey($event, listening)"
  >
    <template v-if="listening">
      <span>{{ listeningText }}</span>
      <span v-if="countdown !== undefined" data-slot="capture__count" :class="CAPTURE_COUNT">
        {{ countdown }}
      </span>
    </template>
    <slot v-else-if="$slots.default" />
    <span v-else data-slot="capture__hint" :class="CAPTURE_HINT">{{ emptyText }}</span>
  </button>
</template>
