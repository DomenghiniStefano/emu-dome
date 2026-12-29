<script setup lang="ts">
// The games search in an empty library (package SCHERMATE.md 02 «L11 · Ricerca dei giochi»,
// a02-015 phone, a02-023 computer): the scene `ed-scan` with Domì in place of the empty state and
// of the progress Banner, «Ricerca in corso» and the games found so far, counted by its
// indeterminate Progress. On the desktop framed (`--framed`, 560 wide in the page's middle). It goes
// by itself when the search ends; a Snackbar then says what it added (useScanSnackbar). «Riduci le
// animazioni» holds its still pose (Scan's own). Under the title «Nella cartella <b>Giochi</b>», the
// folder the scan is reading (its events name it; none for a single file; hidden in streamer mode).
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Progress, ProgressForm } from '@/design-system/components/progress'
import { Scan } from '@/design-system/components/scan'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { uiMode } from '@/composables/useUiMode'
import { library } from '@/lib/library'
import { tvLibraryAt } from '@/components/library/tv/tvLibraryAt'
import { EMPTY } from './variants'

const props = defineProps<{ phone: boolean }>()
const { t } = useI18n()
const found = computed(() => library.progress?.found ?? 0)
const streamer = useStreamerMode()
const folder = computed(() => {
  const name = library.progress?.folder
  return name ? streamer.folder(name) : null
})
// The TV keys' bar names no game's keys over the scene.
onMounted(() => (tvLibraryAt.value = 'scanning'))
onBeforeUnmount(() => (tvLibraryAt.value = 'cover'))
</script>

<template>
  <Scan :title="t('library.scan.scene')" :framed="!props.phone && !uiMode.tv" :class="EMPTY">
    <template v-if="folder" #text>
      <i18n-t keypath="library.scan.in" scope="global">
        <template #folder
          ><b>{{ folder }}</b></template
        >
      </i18n-t>
    </template>
    <Progress
      :form="ProgressForm.Count"
      :label="t('library.scan.title')"
      :detail="t('library.scan.found', { found }, found)"
    />
  </Scan>
</template>
