<script setup lang="ts">
// «Disposizione degli schermi» (a11-035, a11-046): the layout a DS / 3DS game opens with, one
// choice drawn over `screens.cycle`: the first of the cycle. Choosing another turns the cycle to
// start there, its order kept (screenCards.ts `cycleStartingAt`, as G09 does). «Personalizzata» only
// with a custom layout saved at this scope: without one the game skips it (Rust
// `ScreenSettings::from_settings`), so it is neither offered nor shown as the opening one.
// Everything else (level, «Ripristina», the lock, the phone's sheet) is the Settings row's.
import { computed } from 'vue'
import type {
  ConsoleId,
  SettingEntry,
  SettingLevel,
  SettingRow,
  SettingsSchema,
  SettingValue,
} from '@/emu'
import { useI18n } from '@/i18n/typed'
import { cycleStartingAt } from '@/components/quick-menu/screenCards'
import SettingRowView from './SettingRow.vue'
import { chosenList, rowValue } from './settingRowModel'

const props = defineProps<{
  entry: SettingEntry
  row: SettingRow | undefined
  schema: SettingsSchema
  level: SettingLevel
  levelName: (level: SettingLevel) => string
  scoped: boolean
  console?: ConsoleId | null
  highlighted?: boolean
  /** A custom layout (`screens.custom`) is saved at this scope. */
  hasCustom?: boolean
}>()
const emit = defineEmits<{ set: [SettingValue]; reset: [] }>()
const { t } = useI18n()

const cycle = computed(() => chosenList(rowValue(props.entry, props.row)))
const usable = (id: string) => id !== 'custom' || props.hasCustom
const opening = (list: readonly string[]) => list.find(usable) ?? null
const asChoice = computed<SettingEntry>(() => {
  const k = props.entry.kind
  const options = k.type === 'multi' ? k.options.filter(usable) : []
  return {
    ...props.entry,
    kind: { type: 'choice', style: 'list', options, moreAtRuntime: false },
    default: opening(chosenList(props.entry.default)),
  }
})
const asRow = computed(
  () => props.row && { ...props.row, value: opening(chosenList(props.row.value)) },
)
</script>

<template>
  <SettingRowView
    :entry="asChoice"
    :row="asRow"
    :schema="schema"
    :level="level"
    :level-name="levelName"
    :scoped="scoped"
    :console="props.console"
    :highlighted="highlighted"
    :title="t('settingsUi.openingLayout')"
    sub=""
    @reset="emit('reset')"
    @set="v => emit('set', cycleStartingAt(cycle, String(v)))"
  />
</template>
