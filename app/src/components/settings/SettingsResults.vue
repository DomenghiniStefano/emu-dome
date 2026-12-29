<script setup lang="ts">
// The Settings search's results (package SCHERMATE «Ricerca nelle impostazioni», a11-031 …
// a11-033): a block per page, a row per setting (the page's icon, the name with the words found
// in bold, where it is, its value); a row opens its page on that setting (`open`), it changes
// nothing here. A setting drawn on no page (`inline`, drawnOnPage.ts) keeps its own row instead,
// changed here (`set`, `reset`). None found: the empty state.
import { computed, type Component } from 'vue'
import {
  Accessibility,
  Cloud,
  Cpu,
  Gamepad2,
  Gauge,
  Globe,
  Hand,
  Info,
  LibraryBig,
  Monitor,
  Proportions,
  Save,
  Settings,
  Volume2,
  Wrench,
} from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import type {
  ConsoleId,
  SettingEntry,
  SettingKey,
  SettingLevel,
  SettingsSchema,
  SettingValue,
} from '@/emu'
import { msg } from '@/lib/settingsModel'
import { settingValueText } from '@/components/details/gameOverrides'
import { markParts, PALETTE_MARK } from '@/design-system/components/command-palette'
import { EmptyState, EmptyStateShape, IlloScene } from '@/design-system/components/empty-state'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List, ListItem } from '@/design-system/components/list'
import { CLOUD_PAGE } from '@/components/shell/route'
import SettingRowView from './SettingRow.vue'
import { subpageForRow } from './settingsSubpages'
import type { PageValues, ShownSection } from './settingsPage'

const props = defineProps<{
  /** The rows found, one section per page (`searchSections`). */
  sections: ShownSection[]
  values: Record<string, PageValues>
  query: string
  /** The settings drawn on no page: their own rows, at the level edited (the rest as
   * SettingRow's). */
  inline: (e: SettingEntry) => boolean
  schema: SettingsSchema
  level: SettingLevel
  levelName: (level: SettingLevel) => string
  scoped: boolean
  console: ConsoleId | null
}>()
const emit = defineEmits<{
  open: [key: SettingKey]
  set: [key: SettingKey, value: SettingValue]
  reset: [key: SettingKey]
}>()
const { t, te } = useI18n()

const PAGE_ICONS: Record<string, Component> = {
  cloud: Cloud,
  screens: Proportions,
  video: Monitor,
  audio: Volume2,
  speed: Gauge,
  saves: Save,
  touch: Hand,
  pad: Gamepad2,
  general: Settings,
  library: LibraryBig,
  a11y: Accessibility,
  about: Info,
  bios: Cpu,
  consoles: Gamepad2,
  engine: Wrench,
  online: Globe,
}

/** «Impostazioni › Video»; a row of «Cosa sincronizzare» names that page too. */
function where(e: SettingEntry, page: string): string {
  const name = t(msg.page(page))
  return t('search.settingWhere', {
    page:
      page === CLOUD_PAGE && subpageForRow(e.key) === 'sync'
        ? t('search.settingBlock', { page: name, block: t('cloud.page.what') })
        : name,
  })
}
/** A result on a narrow phone: the name and where it is whole, on more lines, and a long value
 * wraps in at most two fifths of the row, so it never cuts them. */
const RESULT_ROW =
  'item-title:whitespace-normal item-sub:whitespace-normal [&>[data-slot=ed-item__trail]]:max-w-2/5 [&>[data-slot=ed-item__trail]]:flex-initial [&>[data-slot=ed-item__trail]]:text-right'

function valueOf(e: SettingEntry, page: string): string | undefined {
  const v = props.values[page]?.[e.key]?.value ?? e.default
  const text = v === null || v === '' ? '' : settingValueText(e, v, { t, te })
  return text || undefined
}

const groups = computed(() =>
  props.sections.map(s => ({
    page: s.page,
    title: t(msg.page(s.page)),
    rows: s.entries.map(e => ({
      key: e.key,
      entry: e,
      own: props.inline(e),
      parts: markParts(t(msg.name(e.key)), props.query.trim()),
      where: where(e, s.page),
      value: valueOf(e, s.page),
    })),
  })),
)
</script>

<template>
  <LabelledBlock v-for="g in groups" :key="g.page" :title="g.title">
    <List>
      <template v-for="r in g.rows" :key="r.key">
        <SettingRowView
          v-if="r.own"
          :entry="r.entry"
          :row="values[g.page]?.[r.key]"
          :schema="schema"
          :level="level"
          :level-name="levelName"
          :scoped="scoped"
          :console="props.console"
          @set="v => emit('set', r.key, v)"
          @reset="emit('reset', r.key)"
        />
        <ListItem
          v-else
          :data-result-key="r.key"
          :class="RESULT_ROW"
          :icon="PAGE_ICONS[g.page] ?? Settings"
          :sub="r.where"
          :value="r.value"
          @click="emit('open', r.key)"
        >
          <template #title>
            <template v-for="(part, i) in r.parts" :key="i">
              <mark v-if="part.mark" :class="PALETTE_MARK">{{ part.text }}</mark>
              <template v-else>{{ part.text }}</template>
            </template>
          </template>
        </ListItem>
      </template>
    </List>
  </LabelledBlock>
  <EmptyState
    v-if="!groups.length"
    :shape="EmptyStateShape.Compact"
    :illo="IlloScene.Search"
    :title="t('settingsUi.noResults', { query: query.trim() })"
    :text="t('settingsUi.noResultsText')"
  />
</template>
