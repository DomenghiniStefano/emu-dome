<script setup lang="ts">
// The rows of «Cartelle dei giochi» › «Cartelle scelte» (#471): one per folder, its name, on a
// computer its path on the muted line and its games beside it; while a search runs, a Progress;
// a folder that cannot be read: its name muted, why (FieldNote) and «Scegli di nuovo…». Every row
// «Scollega»; on a computer «Apri» before it (`canOpen`: not in TV). On the phone the games are
// the muted line, and a folder that cannot be read puts its buttons under the reason, so the
// reason keeps the whole width. A name or path follows streamer mode.
import { Folder, FolderInput, FolderOpen, Unlink } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { Button, ButtonEmphasis, ButtonSize, ButtonTone } from '@/design-system/components/button'
import { FieldNote, NoteTone } from '@/design-system/components/field'
import { List, ListItem } from '@/design-system/components/list'
import { Progress } from '@/design-system/components/progress'
import type { FolderRow } from './folders'

defineProps<{
  rows: FolderRow[]
  phone: boolean
  canOpen: boolean
  /** The folder whose button runs now: it turns. */
  removing: string | null
  replacing: string | null
  opening: string | null
}>()
const emit = defineEmits<{
  remove: [path: string]
  rechoose: [row: FolderRow]
  open: [path: string]
}>()
const { t } = useI18n()
const streamer = useStreamerMode()
const { Low } = ButtonEmphasis
const { Small } = ButtonSize
const { Danger } = ButtonTone

const name = (r: FolderRow) => streamer.folder(r.name)
const count = (r: FolderRow) => t('firstRun.games.count', { n: r.games }, r.games)
function sub(r: FolderRow, phone: boolean): string | undefined {
  if (!phone) return streamer.on.value ? undefined : (r.shownPath ?? undefined)
  if (r.state === 'ok') return count(r)
  if (r.state === 'searching') return t('library.scan.title')
  return undefined
}
const why = (r: FolderRow) =>
  r.state === 'ok' || r.state === 'searching' ? '' : t(`settings.library.folders.value.${r.state}`)
const below = 'mt-1 flex flex-col items-start gap-2'
const acts = 'flex flex-wrap items-center gap-2'
</script>

<template>
  <List class="w-full">
    <ListItem
      v-for="r in rows"
      :key="r.path"
      as="div"
      :icon="Folder"
      :title="name(r)"
      :sub="sub(r, phone)"
      :value="!phone && r.state === 'ok' ? count(r) : undefined"
    >
      <template v-if="why(r)" #title>
        <span class="text-ink-muted">{{ name(r) }}</span>
      </template>
      <template v-if="r.state !== 'ok'" #below>
        <div :class="below">
          <Progress
            v-if="r.state === 'searching'"
            class="w-full"
            :label="phone ? undefined : t('library.scan.title')"
          />
          <FieldNote v-else :tone="NoteTone.Warning">{{ why(r) }}</FieldNote>
          <div v-if="phone && why(r)" :class="acts">
            <Button
              :size="Small"
              :icon="FolderInput"
              :busy="replacing === r.path"
              :aria-label="t('library.folders.chooseAgainName', { name: name(r) })"
              @click="emit('rechoose', r)"
              >{{ t('library.folders.chooseAgain') }}</Button
            >
            <Button
              :emphasis="Low"
              :tone="Danger"
              :size="Small"
              :icon="Unlink"
              :busy="removing === r.path"
              :aria-label="t('library.folders.unlinkName', { name: name(r) })"
              data-folder-remove
              @click="emit('remove', r.path)"
              >{{ t('library.folders.unlink') }}</Button
            >
          </div>
        </div>
      </template>
      <template v-if="!phone || !why(r)" #trail>
        <Button
          v-if="!phone && why(r)"
          :size="Small"
          :icon="FolderInput"
          :busy="replacing === r.path"
          :aria-label="t('library.folders.chooseAgainName', { name: name(r) })"
          @click="emit('rechoose', r)"
          >{{ t('library.folders.chooseAgain') }}</Button
        >
        <Button
          v-if="!phone && canOpen && r.state === 'ok'"
          :emphasis="Low"
          :size="Small"
          :icon="FolderOpen"
          :busy="opening === r.path"
          :aria-label="t('library.folders.openName', { name: name(r) })"
          @click="emit('open', r.path)"
          >{{ t('library.folders.open') }}</Button
        >
        <Button
          :emphasis="Low"
          :tone="Danger"
          :size="Small"
          :icon="Unlink"
          :busy="removing === r.path"
          :aria-label="t('library.folders.unlinkName', { name: name(r) })"
          data-folder-remove
          @click="emit('remove', r.path)"
          >{{ t('library.folders.unlink') }}</Button
        >
      </template>
    </ListItem>
  </List>
</template>
