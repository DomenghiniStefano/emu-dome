<script setup lang="ts">
// One tool (Kit «ToolTiles», `ed-tool`): a <button>, so nav.ts reaches it and clicks it on
// `confirm`. A switch (Muto, A schermo intero, Scambia gli schermi, Chiudi il coperchio) gives
// `pressed`, and when on takes `selected` with the status dot; an action (Cattura schermata, Riavvia
// il gioco) gives none. `disabled`: `aria-disabled`, faded, a press stops here before the caller's
// listeners, nav.ts skips it; described by the ToolTiles' `note`.
import type { Component } from 'vue'
import { computed, inject } from 'vue'
import { TOOL_NOTE_ID } from './toolTiles'
import { TOOL_ICON, TOOL_TILE } from './variants'

const props = withDefaults(
  defineProps<{
    icon: Component
    label: string
    /** A switch: on or off. Absent for an action. */
    pressed?: boolean
    disabled?: boolean
  }>(),
  // Not cast to false: an action has no state.
  { pressed: undefined },
)

const noteId = inject(TOOL_NOTE_ID, () => undefined)
const describedby = computed(() => (props.disabled ? noteId() : undefined))

function guard(e: MouseEvent) {
  if (!props.disabled) return
  e.preventDefault()
  e.stopImmediatePropagation()
}
</script>

<template>
  <button
    type="button"
    data-slot="ed-tool"
    data-ring
    :aria-pressed="pressed === undefined ? undefined : pressed ? 'true' : 'false'"
    :aria-disabled="disabled ? 'true' : undefined"
    :aria-describedby="describedby"
    :class="TOOL_TILE"
    @click.capture="guard"
  >
    <component :is="icon" :class="TOOL_ICON" aria-hidden="true" />
    <span>{{ label }}</span>
  </button>
</template>
