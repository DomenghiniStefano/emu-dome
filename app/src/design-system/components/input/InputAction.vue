<script setup lang="ts">
// An action inside a field (Kit «Input», InputAction): «Cancella», the step arrows ‹ › of a value.
// Not a Button: an icon in a round target with no fill, named by `label` (its accessible name and
// its title). A native <button>, so nav.ts reaches it on its own (in TV too) and clicks it on
// `confirm`. An action that needs words, a confirmation or a risk leaves the field and is a Button.
// `disabled`: `aria-disabled` (the ‹ at the first value), a press stops here, nav.ts skips it.
import type { Component } from 'vue'
import { INPUT_ACTION, INPUT_ACTION_ICON } from './variants'

const props = defineProps<{ icon: Component; label: string; disabled?: boolean }>()

function guard(e: MouseEvent) {
  if (!props.disabled) return
  e.preventDefault()
  e.stopImmediatePropagation()
}
</script>

<template>
  <button
    type="button"
    data-slot="ed-input__action"
    data-ring
    :aria-label="label"
    :title="label"
    :aria-disabled="disabled ? 'true' : undefined"
    :class="INPUT_ACTION"
    @click.capture="guard"
  >
    <component :is="icon" :class="INPUT_ACTION_ICON" aria-hidden="true" />
  </button>
</template>
