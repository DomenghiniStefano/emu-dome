<script setup lang="ts">
// What the sync shows over the app (Trello #31): G05 (a game open on another device), G04 (two
// versions of a save: only outside the game and while no game is starting, since its answer
// writes the game's saves; it waits in the queue meanwhile). The saves going up to Drive show in
// the Cloud's state in the shell (CloudStatus `sync`), never over the app. State in cloudState.ts;
// App.vue places it.
import { computed } from 'vue'
import { flow } from '@/components/game/gameFlow'
import CloudConflictDialog from './CloudConflictDialog.vue'
import CloudInUseDialog from './CloudInUseDialog.vue'
import { answerInUse, cloud } from './cloudState'

const props = defineProps<{ inGame: boolean }>()

const conflict = computed(() =>
  props.inGame || flow.launching ? null : (cloud.conflicts[0] ?? null),
)
</script>

<template>
  <CloudInUseDialog v-if="cloud.inUse" :ask="cloud.inUse" @answer="answerInUse" />
  <!-- Keyed by the game: the next question opens afresh with its newer version chosen. -->
  <CloudConflictDialog v-else-if="conflict" :key="conflict.id" :conflict="conflict" />
</template>
