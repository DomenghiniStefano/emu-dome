<script setup lang="ts">
// The settings a page changes «in prova» (Session level), as compact setting rows; with `level`
// `global`, the ones it sets for this device at once (useDeviceSettings); with `game`, the ones
// it sets for the open game at once (useGameSettings).
import type {
  ConsoleId,
  SettingEntry,
  SettingKey,
  SettingLevel,
  SettingRow,
  SettingsSchema,
  SettingValue,
} from '@/emu'
import SettingRowView from '@/components/settings/SettingRow.vue'
import { useI18n } from '@/i18n/typed'
import { APPLIES_ON_REOPEN } from './view'

const props = defineProps<{
  entries: SettingEntry[]
  rows: Record<string, SettingRow>
  schema: SettingsSchema
  /** Session (default), Global (the device rows) or Game (the game's rows). */
  level?: SettingLevel
  /** The open game's console: an option its games cannot use is disabled with the reason. */
  console?: ConsoleId
}>()
const emit = defineEmits<{ set: [SettingKey, SettingValue] }>()
const { t } = useI18n()
</script>

<template>
  <SettingRowView
    v-for="e in entries"
    :key="e.key"
    :entry="e"
    :row="rows[e.key]"
    :schema="schema"
    :level="level ?? 'session'"
    :level-name="() => ''"
    :scoped="false"
    :console="props.console"
    :note="APPLIES_ON_REOPEN.includes(e.key) ? t('qm.reopen') : undefined"
    compact
    @set="v => emit('set', e.key, v)"
  />
</template>
