<script setup lang="ts">
// «Cartelle dei giochi»'s block of settings' rows («Ricerca», #471), in FoldersPage's slot.
import type { SettingKey, SettingsSchema } from '@/emu'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List } from '@/design-system/components/list'
import SettingRowView from './SettingRow.vue'
import type { ShownSection } from './settingsPage'
import type { useSettingsScope } from './useSettingsScope'
import type { useSettingsValues } from './useSettingsValues'

defineProps<{
  sections: ShownSection[]
  blockTitle: (sec: ShownSection) => string
  schema: SettingsSchema
  scopeBar: ReturnType<typeof useSettingsScope>
  store: ReturnType<typeof useSettingsValues>
  lit: SettingKey | null
}>()
</script>

<template>
  <LabelledBlock v-for="sec in sections" :key="sec.id" :title="blockTitle(sec)">
    <List>
      <SettingRowView
        v-for="e in sec.entries"
        :key="e.key"
        :entry="e"
        :row="store.values[sec.page]?.[e.key]"
        :schema="schema"
        :level="scopeBar.effective.value"
        :level-name="scopeBar.levelName"
        :scoped="scopeBar.scoped.value"
        :console="null"
        :highlighted="lit === e.key"
        @set="v => store.set(e.key, v)"
        @reset="store.reset(e.key)"
      />
    </List>
  </LabelledBlock>
</template>
