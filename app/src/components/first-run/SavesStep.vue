<script setup lang="ts">
// Step 3 (S05, a01-140 … a01-143, «Facoltativo»): the saves of another emulator. Two rows, DeSmuME
// and any other emulator, each with «Scegli una cartella…» (imported at once: the row then says how
// many, after the check, and its button «Scegli un’altra cartella…»), and Google Drive
// «Prossimamente». On the phone, the note that Android keeps other apps' folders closed.
import { computed, useId } from 'vue'
import { CircleCheck, FolderOpen } from '@lucide/vue'
import { useI18n, type MessageKey } from '@/i18n/typed'
import type { FolderImport } from '@/emu'
import { Button, ButtonSize } from '@/design-system/components/button'
import { FieldNote } from '@/design-system/components/field'
import { List } from '@/design-system/components/list'
import { SettingRow } from '@/design-system/components/setting-row'
import OnbHead from './OnbHead.vue'
import type { FolderResult } from './useFirstRunImports'

const props = defineProps<{
  titleId: string
  touch: boolean
  imported: Record<FolderImport, FolderResult | null>
  running: FolderImport | null
  last: ({ what: FolderImport } & FolderResult) | null
  /** Some saves came in: the head says so. */
  done: boolean
  /** The games search is still running: the saves are matched to the library's games, which it
   * lists only at its end, so the picks wait, with the reason. */
  scanning: boolean
}>()
const waitId = useId()
const emit = defineEmits<{ pick: [what: FolderImport] }>()
const { t } = useI18n()

const NAME: Record<FolderImport, MessageKey> = {
  desmume: 'firstRun.saves.desmume',
  any: 'firstRun.saves.other',
}
const ROWS: { what: FolderImport; name: MessageKey; hint: MessageKey }[] = [
  { what: 'desmume', name: NAME.desmume, hint: 'firstRun.saves.desmumeHint' },
  { what: 'any', name: NAME.any, hint: 'firstRun.saves.otherHint' },
]

const action = (what: FolderImport) =>
  t(props.imported[what] === null ? 'library.chooseFolder' : 'firstRun.games.pickOther')
/** A folder's result: how many came in; with none, how many it held with no game to match (a
 * wrong folder and wrong file names do not look the same). */
const outcome = (r: FolderResult) =>
  r.n > 0
    ? t('firstRun.saves.imported', { n: r.n }, r.n)
    : t('firstRun.saves.unmatched', { n: r.found }, r.found)
/** Said once an import ends (nothing at the mount). */
const announced = computed(() => {
  const last = props.last
  return last
    ? t('firstRun.saves.importedIn', { name: t(NAME[last.what]), what: outcome(last) })
    : ''
})
</script>

<template>
  <OnbHead
    :title-id="titleId"
    :title="t(done ? 'firstRun.saves.doneTitle' : 'firstRun.saves.title')"
    :console="t('firstRun.stepOptional', { n: 3, total: 3 })"
  >
    {{ t(done ? 'firstRun.saves.doneLead' : 'firstRun.saves.lead') }}
  </OnbHead>
  <FieldNote v-if="scanning" :id="waitId" class="cs-aiuto">
    {{ t('firstRun.saves.waitSearch') }}
  </FieldNote>
  <List>
    <SettingRow v-for="r in ROWS" :key="r.what" :title="t(r.name)" :desc="t(r.hint)">
      <template v-if="imported[r.what]" #desc>
        <span :class="imported[r.what]!.n > 0 && 'cs-fatto'">
          <CircleCheck v-if="imported[r.what]!.n > 0" aria-hidden="true" />
          {{ outcome(imported[r.what]!) }}
        </span>
      </template>
      <template #default="{ describedby }">
        <Button
          :size="ButtonSize.Small"
          :icon="FolderOpen"
          :busy="running === r.what"
          :disabled="scanning || (running !== null && running !== r.what)"
          :aria-label="t('firstRun.saves.pickFor', { action: action(r.what), name: t(r.name) })"
          :aria-describedby="
            scanning ? [describedby, waitId].filter(Boolean).join(' ') : describedby
          "
          @click="emit('pick', r.what)"
        >
          {{ action(r.what) }}
        </Button>
      </template>
    </SettingRow>
    <SettingRow :title="t('firstRun.saves.drive')" :desc="t('firstRun.saves.driveDesc')" soon />
  </List>
  <FieldNote v-if="touch" class="cs-aiuto">{{ t('firstRun.saves.android') }}</FieldNote>
  <p role="status" class="sr-only">{{ announced }}</p>
</template>
