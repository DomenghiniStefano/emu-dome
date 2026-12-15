<script setup lang="ts">
// The face keys together (Kit `.ed-pad__faces`): PadKeys with their `data-key` (A B X Y), placed in
// Nintendo's rhombus, or on a diagonal with `two` (Game Boy, Game Boy Advance: A up right, B down
// left).
import { padFacesVariants } from './variants'

withDefaults(defineProps<{ two?: boolean }>(), { two: false })
</script>

<template>
  <div data-slot="ed-pad__faces" :class="padFacesVariants({ two })"><slot /></div>
</template>
