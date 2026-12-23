<script setup lang="ts">
// S06: an import of saves from a folder (DeSmuME's, or any other), a SettingRow. Pick a folder,
// see what it holds, then import the saves that match library games.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { FolderOpen, Import } from '@lucide/vue'
import { Button, ButtonSize } from '@/design-system/components/button'
import { SettingRow } from '@/design-system/components/setting-row'
import { canImport, importLine, type ImportState } from './imports'
import type { ImportAction } from './useFirstRunImports'

const props = defineProps<{
  name: string
  /** What the picker's button is named after: «Scegli una cartella…: DeSmuME». */
  short: string
  /** What the line says before a folder is picked. */
  hint: string
  state: ImportState
  /** Any row's action is running: this row's buttons wait. */
  busy: boolean
  /** The action this row runs now (its button turns), null when none. */
  running: ImportAction | null
}>()
const emit = defineEmits<{ pick: []; import: [] }>()
const { t } = useI18n()
const streamer = useStreamerMode()

const line = computed(() => {
  const l = importLine(props.state)
  switch (l.kind) {
    case 'hint':
      return props.hint
    case 'imported':
      return t('firstRun.ready.imported', l.n)
    case 'found': {
      const where = t('firstRun.ready.found', { n: l.n, folder: streamer.folder(l.folder) }, l.n)
      return l.matched === null
        ? where
        : `${where} · ${t('firstRun.ready.matched', { n: l.matched }, l.matched)}`
    }
  }
  return props.hint
})
const matches = computed(() => props.state.found?.matches.length ?? 0)
</script>

<template>
  <SettingRow v-slot="{ describedby }" :title="name" :desc="line">
    <Button
      v-if="canImport(state)"
      :size="ButtonSize.Small"
      :icon="Import"
      :busy="running === 'import'"
      :disabled="busy && running !== 'import'"
      :aria-describedby="describedby"
      @click="emit('import')"
    >
      {{ t('firstRun.ready.import', { n: matches }, matches) }}
    </Button>
    <Button
      v-else
      :size="ButtonSize.Small"
      :icon="FolderOpen"
      :busy="running === 'pick'"
      :disabled="busy && running !== 'pick'"
      :aria-label="t('firstRun.ready.pickFolder', { name: short })"
      :aria-describedby="describedby"
      @click="emit('pick')"
    >
      {{ t('library.chooseFolder') }}
    </Button>
  </SettingRow>
</template>
