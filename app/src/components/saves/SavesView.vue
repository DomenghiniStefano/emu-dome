<script setup lang="ts">
// Saves as a place of its own in the shell, until the Settings tree shows its pages: «Tutti i
// salvataggi» (AllSavesPage) and «Importa un salvataggio» (ImportSavePage). Arriving to import
// (`arrival.importing`: a game's details, Settings' `saves.import`), B and «Annulla» go back where
// it was asked from; from «Tutti i salvataggi», back to it.
import { ref } from 'vue'
import type { GameId, LibraryGame } from '@/emu'
import {
  SectionPageWidth,
  sectionPageVariants,
} from '@/design-system/components/section-page/variants'
import AllSavesPage from './AllSavesPage.vue'
import ImportSavePage from './ImportSavePage.vue'

const props = defineProps<{
  /** The shell's route, read on mount: the import asked for, and for which game. */
  arrival: { game: GameId | null; importing: boolean } | null
}>()
const emit = defineEmits<{
  back: []
  openDetails: [LibraryGame]
  openLibrary: []
}>()

// Read once: the shell drops the arrival after this place has mounted.
const arrived = props.arrival?.importing === true
const game = props.arrival?.game ?? null
const importing = ref(arrived)

function closeImport() {
  if (arrived) emit('back')
  else importing.value = false
}
</script>

<template>
  <!-- The pages grow with their content: this place gives them the margins and the scroll. -->
  <div :class="[sectionPageVariants({ width: SectionPageWidth.Wide }), 'flex-1']">
    <ImportSavePage v-if="importing" :game="game" @close="closeImport" />
    <AllSavesPage
      v-else
      @close="emit('back')"
      @open-details="g => emit('openDetails', g)"
      @open-library="emit('openLibrary')"
      @open-import="importing = true"
    />
  </div>
</template>
