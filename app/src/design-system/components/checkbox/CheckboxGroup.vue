<script setup lang="ts">
// Several Checkboxes that belong together (frame r02-l03 «Mostra»: a `role="group"` column named by
// its GroupLabel): one row under the other, 48 apart on the phone as the RadioGroup's, so the
// body's gap around it does not open between the rows. `label`: the group's name, as RadioGroup's.
import { CHECK_GROUP } from './variants'

defineProps<{ label: string }>()
</script>

<template>
  <div data-slot="ed-check-group" role="group" :aria-label="label" :class="CHECK_GROUP">
    <slot />
  </div>
</template>
