<script setup lang="ts">
// The dashed place for one's own image, after an ImagePick's group (its `add` slot): a button as
// tall as a cover, its words the screen's («Scegli un'immagine…», «Scegli un'altra immagine…»).
import { ImageIcon } from '@lucide/vue'
import { IMAGEPICK_ADD, IMAGEPICK_ADD_ICON } from './variants'
</script>

<template>
  <button type="button" data-slot="ed-imagepick__add" data-ring :class="IMAGEPICK_ADD">
    <ImageIcon :class="IMAGEPICK_ADD_ICON" aria-hidden="true" />
    <span><slot /></span>
  </button>
</template>
