<script setup lang="ts">
// The top of Impostazioni › Salvataggi (a11-037, a11-038): «Tutti i salvataggi», with how many
// games have saves, and «Importa un salvataggio…», each a row that opens its page (AllSavesPage,
// ImportSavePage). The page's choices under them are the settings' own rows.
import { computed, onMounted, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useSettingsChanged } from '@/composables/useSettingsChanged'
import { useErrorSink } from '@/composables/useToasts'
import { library } from '@/lib/library'
import { List, ListItem, ListItemTrail } from '@/design-system/components/list'
import { useSavesOverview } from './useSavesOverview'
import { useSavesSettings } from './useSavesSettings'

const emit = defineEmits<{ openAll: []; openImport: [] }>()

const { t } = useI18n()
const fail = useErrorSink()
const settings = useSavesSettings(fail)
const { loaded, withSaves, load } = useSavesOverview(settings.slotCount, fail)
const count = computed(() =>
  loaded.value ? t('saves.all.games', { n: withSaves.value.length }, withSaves.value.length) : '',
)

onMounted(async () => {
  await settings.load()
  await load()
})
watch(
  () => library.games,
  () => void load(),
)
useSettingsChanged(['saves.slots'], () => void settings.load().then(load))
</script>

<template>
  <!-- `data-page-row`: ▶ from the category lands on «Tutti i salvataggi», the page's first row. -->
  <List data-page-row>
    <ListItem
      :title="t('settingsUi.allSaves')"
      :sub="count"
      :trail="ListItemTrail.Page"
      @click="emit('openAll')"
    />
    <!-- The catalogue's `saves.import` drawn here: a search for it lands on this row. -->
    <ListItem
      data-setting-key="saves.import"
      :title="t('saves.importOne')"
      :sub="t('saves.all.importSub')"
      :trail="ListItemTrail.Page"
      @click="emit('openImport')"
    />
  </List>
</template>
