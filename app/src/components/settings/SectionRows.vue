<script setup lang="ts">
// One block of a schema page: its title and its rows, a row per setting, the speeds' range and the
// opening layout with their own rows.
import { computed } from 'vue'
import type { SettingEntry, SettingKey, SettingsSchema } from '@/emu'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List } from '@/design-system/components/list'
import { useI18n } from '@/i18n/typed'
import { lockReason } from '@/lib/settingsModel'
import OpeningLayoutRow from './OpeningLayoutRow.vue'
import SettingRowView from './SettingRow.vue'
import SpeedRangeRow from './SpeedRangeRow.vue'
import { chosenList, rowValue } from './settingRowModel'
import { RANGE_FAST, RANGE_SLOW, rangedSpeeds, type ShownSection } from './settingsPage'
import type { useSettingsScope } from './useSettingsScope'
import type { useSettingsValues } from './useSettingsValues'

const LAYOUT_CYCLE: SettingKey = 'screens.cycle'
const LAYOUT_CUSTOM: SettingKey = 'screens.custom'

const props = defineProps<{
  section: ShownSection
  title: string
  /** The phone's frame draws no aside beside a block's title. */
  oneColumn: boolean
  schema: SettingsSchema
  byKey: Map<string, SettingEntry>
  scopeBar: ReturnType<typeof useSettingsScope>
  store: ReturnType<typeof useSettingsValues>
  lit: SettingKey | null
}>()
const emit = defineEmits<{
  openPad: []
  openCloud: []
  openVideo: []
  choose: [SettingKey]
  edit: [SettingKey]
}>()
const { t } = useI18n()

const level = computed(() => props.scopeBar.effective.value)
const scopeConsole = computed(() => {
  const s = props.scopeBar.scope.value
  return 'console' in s ? s.console : null
})
const row = (key: SettingKey) => props.store.values[props.section.page]?.[key]

/** «Lento e Veloce (scorciatoie)»: `speed.slow` drawn with `speed.ffval` on one range row
 * (SpeedRangeRow), where both are in the block and neither is locked at the level edited. */
const ranged = computed(() =>
  rangedSpeeds(
    props.section,
    e => lockReason(e, props.schema, level.value, scopeConsole.value) !== null,
  ),
)
/** The row the cycle's editor goes under: «Disposizione libera», else (filtered out, «Mostra
 * solo le modificate») the opening layout's own. */
const cycleEditorAfter = computed(() =>
  props.section.entries.some(x => x.key === LAYOUT_CUSTOM) ? LAYOUT_CUSTOM : LAYOUT_CYCLE,
)
const hasCycle = computed(() => props.section.entries.some(x => x.key === LAYOUT_CYCLE))
/** A custom layout (`screens.custom`) is saved at the level edited. */
const hasCustomLayout = computed(() => {
  const e = props.byKey.get(LAYOUT_CUSTOM)
  return !!e && chosenList(rowValue(e, props.store.values[e.page]?.[e.key])).length > 0
})
/** «Cartelle dei giochi» (#471, the folders' summary row): «Solo su questo computer» beside its
 * title, as on its page. */
const aside = computed(() =>
  !props.oneColumn && props.section.entries.some(e => e.kind.type === 'folders')
    ? t(`settingsUi.onlyHere.${props.schema.device}`)
    : undefined,
)
/** The page's own block (the catalogue's `untitled`): its title is kept for screen readers only
 * (r11 «Audio», «Velocità di gioco», «Accessibilità», «Informazioni»). */
const ownBlock = computed(
  () =>
    !!props.schema.sections.find(s => s.page === props.section.page && s.id === props.section.id)
      ?.untitled,
)
</script>

<template>
  <LabelledBlock :title="title" :aside="aside" :hide-title="ownBlock">
    <List>
      <template v-for="e in section.entries" :key="e.key">
        <SpeedRangeRow
          v-if="e.key === RANGE_FAST && ranged"
          :slow="byKey.get(RANGE_SLOW)!"
          :fast="e"
          :slow-row="row(RANGE_SLOW)"
          :fast-row="row(e.key)"
          :level="level"
          :highlighted="lit === RANGE_SLOW || lit === RANGE_FAST"
          @set="store.set"
          @reset="store.reset"
        />
        <OpeningLayoutRow
          v-else-if="e.key === LAYOUT_CYCLE"
          :entry="e"
          :row="row(e.key)"
          :schema="schema"
          :level="level"
          :level-name="scopeBar.levelName"
          :scoped="scopeBar.scoped.value"
          :console="scopeConsole"
          :highlighted="lit === e.key"
          :has-custom="hasCustomLayout"
          @set="v => store.set(e.key, v)"
          @reset="store.reset(e.key)"
        />
        <SettingRowView
          v-else-if="!(e.key === RANGE_SLOW && ranged)"
          video-link
          :entry="e"
          :row="row(e.key)"
          :image-row="e.key === 'video.surround' ? row('video.surroundImg') : undefined"
          :schema="schema"
          :level="level"
          :level-name="scopeBar.levelName"
          :scoped="scopeBar.scoped.value"
          :console="scopeConsole"
          :highlighted="lit === e.key"
          @set="v => store.set(e.key, v)"
          @reset="store.reset(e.key)"
          @open="emit('openPad')"
          @open-cloud="emit('openCloud')"
          @open-video="emit('openVideo')"
          @choose="emit('choose', e.key)"
          @edit="emit('edit', e.key)"
        />
        <!-- Which layouts L3 + R3 steps through, and their order: under «Disposizione libera»
             (not in the frames, kept). -->
        <SettingRowView
          v-if="e.key === cycleEditorAfter && hasCycle"
          :entry="byKey.get(LAYOUT_CYCLE)!"
          :row="row(LAYOUT_CYCLE)"
          :schema="schema"
          :level="level"
          :level-name="scopeBar.levelName"
          :scoped="scopeBar.scoped.value"
          :console="scopeConsole"
          @set="v => store.set(LAYOUT_CYCLE, v)"
          @reset="store.reset(LAYOUT_CYCLE)"
        />
      </template>
    </List>
  </LabelledBlock>
</template>
