<script setup lang="ts">
// The quick menu's top (`ed-qm__top`, bundle-aggiunte 603-612). The first level: the game's name
// (`ed-qm__name`, cut with an ellipsis) and, in the `actions` slot, «Chiudi il gioco» (a Medium
// DangerInk). An inner level (`back`): ← (AppBarBack, «Indietro»; none in TV, where B goes back)
// and the level's title, nothing else. A line under it once the body has scrolled.
import { inject } from 'vue'
import { AppBarBack } from '@/design-system/components/app-shell'
import { QM_STATE } from './qmState'
import { QM_NAME, QM_TOP } from './variants'

defineProps<{ title: string; back?: boolean }>()
const emit = defineEmits<{ back: [] }>()
const state = inject(QM_STATE, null)
</script>

<template>
  <div
    data-slot="ed-qm__top"
    :data-scrolled="state?.scrolled.value ? '' : undefined"
    :class="QM_TOP"
  >
    <!-- `data-qm-back`: where the screen puts the focus on a level with no control yet. -->
    <AppBarBack v-if="back" data-qm-back @back="emit('back')" />
    <h2 data-slot="ed-qm__name" :class="QM_NAME">{{ title }}</h2>
    <slot name="actions" />
  </div>
</template>
