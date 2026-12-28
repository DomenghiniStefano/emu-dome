<script setup lang="ts">
// Files or folders dragged over the window, outside the game (package SCHERMATE.md 02 «L01 ·
// Trascina un file», a02-018, desktop only: nothing can be dragged onto a phone or a TV): the scrim
// over everything and the framed empty state lit (`dropping`) inside it, its illustration
// `ed-illo--drop ed-illo--xl`; what is dropped goes into the library (useDropTarget.ts, App.vue).
import { useI18n } from '@/i18n/typed'
import {
  EmptyState,
  EmptyStateShape,
  IlloScene,
  IlloSize,
} from '@/design-system/components/empty-state'
import { DROP, DROP_SCRIM } from './variants'

const { t } = useI18n()
</script>

<template>
  <div data-slot="ed-scrim" :class="DROP_SCRIM" aria-hidden="true">
    <EmptyState
      :shape="EmptyStateShape.Framed"
      :illo="IlloScene.Drop"
      :illo-size="IlloSize.Xl"
      :title="t('library.drop')"
      dropping
      :class="DROP"
    />
  </div>
</template>
