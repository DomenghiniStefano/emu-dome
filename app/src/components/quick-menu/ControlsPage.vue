<script setup lang="ts">
// G10 «Controlli» (frames r06-g10-controlli-del-gioco-d / -p / -t): the controller in use, the
// controller shortcuts, remapping (not yet), on a touch screen the row to the C06 touch controls
// editor (#29), then the rows the frames do not draw, kept reachable: the touch controls' settings
// «in prova», the rows set for this device or this game at once (`touch.tvib`; a DS game's
// «Schermo sotto come touchpad», #244). On a touch screen with no controller the line names the
// touch controls and the shortcuts wait for a controller (#150, controlsPage.ts); the editor's row
// is then the first to take the focus.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import type { Pos, SettingEntry, SettingKey, SettingRow, SettingsSchema, SettingValue } from '@/emu'
import { ListItem, ListItemTrail } from '@/design-system/components/list'
import { SettingRow as SettingRowView } from '@/design-system/components/setting-row'
import { posName } from '@/lib/controls'
import MenuList from './MenuList.vue'
import SessionSettingRows from './SessionSettingRows.vue'
import { FocusMark } from './view'
import { controlsPageInput } from './controlsPage'

const props = defineProps<{
  /** The controller in use, null with none. */
  controller: string | null
  entries: SettingEntry[]
  rows: Record<string, SettingRow>
  schema: SettingsSchema | null
  modifier: Pos
  /** The shortcuts that have a button. */
  shortcutCount: number
  /** A touch screen: the row that opens the C06 touch controls editor (#29). */
  touch: boolean
  /** The rows set for this device at once (`touch.tvib`, #114) and their Global values. */
  deviceEntries: SettingEntry[]
  deviceRows: Record<string, SettingRow>
  /** The rows set for the open game at its Game level at once (`touch.tbpad`, #244). */
  gameEntries: SettingEntry[]
  gameRows: Record<string, SettingRow>
}>()
const emit = defineEmits<{
  set: [SettingKey, SettingValue]
  setDevice: [SettingKey, SettingValue]
  setGame: [SettingKey, SettingValue]
  shortcuts: [Event]
  touchEdit: [Event]
}>()

const { t } = useI18n()
const input = computed(() => controlsPageInput(props.touch, props.controller !== null))
const shortcutsMarks = { [FocusMark.Shortcuts]: '', [FocusMark.SubInitial]: '' }
const touchEditMarks = computed(() => ({
  [FocusMark.TouchEdit]: '',
  ...(input.value.shortcuts ? {} : { [FocusMark.SubInitial]: '' }),
}))
</script>

<template>
  <MenuList>
    <SettingRowView :title="t('qm.controller')" :desc="controller ?? t(input.noController)" />
    <ListItem
      v-if="input.shortcuts"
      v-bind="shortcutsMarks"
      :title="t('qm.shortcuts')"
      :sub="t('qm.shortcutsHint', { modifier: posName('generic', modifier, false) })"
      :value="String(shortcutCount)"
      :trail="ListItemTrail.Page"
      @click="emit('shortcuts', $event)"
    />
    <ListItem :title="t('qm.remap')" :sub="t('qm.notYet')" :trail="ListItemTrail.Page" disabled />
    <ListItem
      v-if="touch"
      v-bind="touchEditMarks"
      :title="t('qm.editLayout')"
      :sub="t('qm.editLayoutHint')"
      :trail="ListItemTrail.Page"
      @click="emit('touchEdit', $event)"
    />
    <SessionSettingRows
      v-if="schema"
      :entries="entries"
      :rows="rows"
      :schema="schema"
      @set="(key, v) => emit('set', key, v)"
    />
    <SessionSettingRows
      v-if="schema && deviceEntries.length > 0"
      :entries="deviceEntries"
      :rows="deviceRows"
      :schema="schema"
      level="global"
      @set="(key, v) => emit('setDevice', key, v)"
    />
    <SessionSettingRows
      v-if="schema && gameEntries.length > 0"
      :entries="gameEntries"
      :rows="gameRows"
      :schema="schema"
      level="game"
      @set="(key, v) => emit('setGame', key, v)"
    />
  </MenuList>
</template>
