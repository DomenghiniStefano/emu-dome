<script setup lang="ts">
// Ridisegno 2 · 03: the preview beside a page's settings (`ed-preview`, DS.md: Schermi, an
// image's look on the computer), still while the page scrolls: its title (also its name), the
// shot (`src`, described by `alt`) and the note under it; the slot is the note (the choice's name
// in `<b>`, then what it does).
import { PREVIEW, PREVIEW_IMG, PREVIEW_NOTE, PREVIEW_SHOT, PREVIEW_TITLE } from './variants'

defineProps<{ title: string; src: string; alt: string }>()
</script>

<template>
  <aside data-slot="ed-preview" :aria-label="title" :class="PREVIEW">
    <p data-slot="ed-preview__title" :class="PREVIEW_TITLE">{{ title }}</p>
    <div data-slot="ed-preview__shot" :class="PREVIEW_SHOT">
      <img :src="src" :alt="alt" :class="PREVIEW_IMG" />
    </div>
    <p v-if="$slots.default" data-slot="ed-preview__note" :class="PREVIEW_NOTE"><slot /></p>
  </aside>
</template>
