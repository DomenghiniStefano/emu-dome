<script setup lang="ts">
// V05 «Importa un salvataggio» (a08-014 … a08-019), a page of Impostazioni › Salvataggi, also
// opened from a game's details with that game chosen (`game`): what happens first (a backup), the
// card (SavesImport) and «Scegli il gioco» (PickGameDialog, its sheet dragged by the handle).
// After the import, or «Annulla», the page closes (`close`).
import { computed, onMounted } from 'vue'
import { useI18n } from '@/i18n/typed'
import type { GameId } from '@/emu'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useErrorSink, useToasts } from '@/composables/useToasts'
import { library } from '@/lib/library'
import PickGameDialog from './PickGameDialog.vue'
import SavesImport, { type ImportForm } from './SavesImport.vue'
import SettingsSubpage from './SettingsSubpage.vue'
import { sortByTitle } from './savesModel'
import { useSaveImport } from './useSaveImport'
import { useSavesSettings } from './useSavesSettings'

const props = defineProps<{ game?: GameId | null }>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const toasts = useToasts()
const fail = useErrorSink()

const settings = useSavesSettings(fail)
const importer = useSaveImport(settings.slotCount, fail, async () => {
  toasts.notify(t('saves.imported'))
  emit('close')
})
const { candidate, target, targetFound, targetSaves, targetFailed } = importer
const { choosingGame, importing, picking } = importer
const games = computed(() => sortByTitle(library.games))

const layout = useDeviceLayout()
const form = computed<ImportForm>(() =>
  !layout.touchDensity.value ? 'side' : layout.portrait.value ? 'page' : 'split',
)

onMounted(async () => {
  await settings.load()
  if (props.game) await importer.resetFor(props.game)
})
</script>

<template>
  <SettingsSubpage
    :title="t('saves.importer.title')"
    :lead="t('saves.importer.intro')"
    @close="emit('close')"
  >
    <SavesImport
      :candidate="candidate"
      :target="target"
      :target-found="targetFound"
      :target-saves="targetSaves"
      :target-failed="targetFailed"
      :importing="importing"
      :picking="picking"
      :form="form"
      @pick-file="importer.pickFile"
      @choose-game="choosingGame = true"
      @cancel="emit('close')"
      @import="importer.run"
    />
    <PickGameDialog
      v-model:open="choosingGame"
      :games="games"
      :chosen="target"
      @choose="importer.chooseTarget"
    />
  </SettingsSubpage>
</template>
