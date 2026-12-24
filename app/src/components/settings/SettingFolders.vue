<script setup lang="ts">
// The game folders' row of Settings › Libreria (`library.folders`, #471): «Cartelle scelte», how
// many folders and games, «N cartelle non raggiungibili» when any is, and «Gestisci cartelle»
// («Gestisci» on the phone), which opens the page «Cartelle dei giochi» (FoldersPage) where they
// are added, searched again, chosen again and unlinked. The phone draws it without the icon.
import { computed } from 'vue'
import { Folder, FolderCog } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { Button, ButtonSize } from '@/design-system/components/button'
import { FieldNote, NoteTone } from '@/design-system/components/field'
import { ListItem } from '@/design-system/components/list'
import { library } from '@/lib/library'

const props = defineProps<{
  settingKey: string
  title: string
  /** The paths chosen (the setting's value). */
  folders: string[]
  /** The phone: the button's short words. */
  phone: boolean
  disabled: boolean
}>()
const emit = defineEmits<{ manage: [] }>()
const { t } = useI18n()

const summary = computed(() => {
  const n = props.folders.length
  const games = library.games.filter(g => g.folder !== null && props.folders.includes(g.folder))
  const m = games.length
  return `${t('library.folders.count', { n }, n)} · ${t('firstRun.games.count', { n: m }, m)}`
})
const unreachable = computed(
  () =>
    library.folders.filter(f => props.folders.includes(f.path) && f.access !== 'reachable').length,
)
</script>

<template>
  <ListItem
    as="div"
    :data-setting-key="settingKey"
    :icon="phone ? undefined : Folder"
    :title="title"
    :sub="summary"
  >
    <template v-if="unreachable" #below>
      <FieldNote :tone="NoteTone.Warning">{{
        t('library.folders.unreachable', { n: unreachable }, unreachable)
      }}</FieldNote>
    </template>
    <template #trail>
      <Button
        :size="ButtonSize.Small"
        :icon="FolderCog"
        :disabled="disabled"
        @click="emit('manage')"
        >{{ phone ? t('library.folders.manageShort') : t('library.folders.manage') }}</Button
      >
    </template>
  </ListItem>
</template>
