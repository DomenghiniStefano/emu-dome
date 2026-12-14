<script setup lang="ts">
// S06: an import of saves from a folder (DeSmuME's, or any other). Pick a folder, see what it
// holds, then import the saves that match library games.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { FolderOpen, Import } from '@lucide/vue'
import { Button, ButtonFade } from '@/design-system-legacy/components/button'
import { canImport, importLine, type ImportState } from './imports'
import type { ImportAction } from './useFirstRunImports'
import ReadyRow from './ReadyRow.vue'

const props = defineProps<{
  name: string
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
  <ReadyRow :name="name">
    <div class="text-legacy-caption text-legacy-ink-muted wrap-anywhere">{{ line }}</div>
    <template #action>
      <Button
        v-if="canImport(state)"
        :fade="ButtonFade.Dim"
        :icon="Import"
        :loading="running === 'import'"
        :disabled="busy && running !== 'import'"
        @click="emit('import')"
      >
        {{ t('firstRun.ready.import', { n: matches }, matches) }}
      </Button>
      <Button
        v-else
        :fade="ButtonFade.Dim"
        :icon="FolderOpen"
        :loading="running === 'pick'"
        :disabled="busy && running !== 'pick'"
        @click="emit('pick')"
      >
        {{ t('library.chooseFolder') }}
      </Button>
    </template>
  </ReadyRow>
</template>
