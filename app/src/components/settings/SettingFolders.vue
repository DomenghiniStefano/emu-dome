<script setup lang="ts">
// The game folders' row of Settings › Libreria (`library.folders`, #471): «Cartelle scelte» with
// «Modificato» after it when changed (the setting rows' mark, SettingRow's), how many folders and
// games («Nessuna cartella» alone when none), «N cartelle non raggiungibili» when any is, and
// «Gestisci cartelle» («Gestisci» on the phone, `touchDensity` as FoldersPage reads it), which
// opens the page «Cartelle dei giochi» (FoldersPage) where they are added, searched again, chosen
// again and unlinked. The phone draws it without the icon (no lead at all). Gone while it holds the
// focus, it hands it on as SettingRow does.
import { computed, ref } from 'vue'
import { Folder, FolderCog } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { Button, ButtonSize } from '@/design-system/components/button'
import { FieldNote, NoteTone } from '@/design-system/components/field'
import { ListItem } from '@/design-system/components/list'
import { SETTING_HEAD, SETTING_MARK } from '@/design-system/components/setting'
import { useFocusKeptOnUnmount } from '@/design-system/components/setting-row'
import { library } from '@/lib/library'

const props = defineProps<{
  settingKey: string
  title: string
  /** The paths chosen (the setting's value). */
  folders: string[]
  /** Changed at the level edited: «Modificato» (no way back: the folders change on their page). */
  modified: boolean
  disabled: boolean
}>()
const emit = defineEmits<{ manage: [] }>()
const { t } = useI18n()
const phone = useDeviceLayout().touchDensity
// Gone while it holds the focus («Solo le modificate»): handed on as every setting row does.
const item = ref<{ $el: HTMLElement } | null>(null)
useFocusKeptOnUnmount(() => item.value?.$el)

const summary = computed(() => {
  const n = props.folders.length
  const folders = t('library.folders.count', { n }, n)
  if (n === 0) return folders
  const m = library.games.filter(g => g.folder !== null && props.folders.includes(g.folder)).length
  return `${folders} · ${t('firstRun.games.count', { n: m }, m)}`
})
const unreachable = computed(
  () =>
    library.folders.filter(f => props.folders.includes(f.path) && f.access !== 'reachable').length,
)
</script>

<template>
  <ListItem
    ref="item"
    as="div"
    :data-setting-key="settingKey"
    :icon="phone ? undefined : Folder"
    :title="title"
    :sub="summary"
  >
    <template #title>
      <span :class="SETTING_HEAD">
        <span>{{ title }}</span>
        <span v-if="modified" data-slot="ed-setting__mark" :class="SETTING_MARK">{{
          t('ds.setting.modified')
        }}</span>
      </span>
    </template>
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
