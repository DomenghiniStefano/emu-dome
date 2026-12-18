<script setup lang="ts">
// Files or folders dragged over the window, outside the game (r02 «Trascina un file», desktop only:
// nothing can be dragged onto a phone or a TV): the scrim over everything and the framed empty state
// lit (`dropping`) inside it; what is dropped goes into the library (useDropTarget.ts, App.vue).
import { Library } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { EmptyState, EmptyStateShape } from '@/design-system/components/empty-state'
import { DROP, DROP_SCRIM } from './variants'

const { t } = useI18n()
</script>

<template>
  <div data-slot="ed-scrim" :class="DROP_SCRIM" aria-hidden="true">
    <EmptyState
      :shape="EmptyStateShape.Framed"
      :icon="Library"
      :title="t('library.drop')"
      dropping
      :class="DROP"
    />
  </div>
</template>
