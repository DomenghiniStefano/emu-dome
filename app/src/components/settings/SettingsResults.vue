<script setup lang="ts">
// The Settings search's results (package SCHERMATE «Ricerca nelle impostazioni», a11-031 …
// a11-033): a block per page, a row per setting (the page's icon, the name with the words found
// in bold, where it is, its value); a row opens its page on that setting (`open`), it changes
// nothing here. None found: the empty state.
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
import type { SettingEntry, SettingKey } from '@/emu'
import { msg } from '@/lib/settingsModel'
import { settingValueText } from '@/components/details/gameOverrides'
import { markParts, PALETTE_MARK } from '@/design-system/components/command-palette'
import { EmptyState, EmptyStateShape, IlloScene } from '@/design-system/components/empty-state'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List, ListItem } from '@/design-system/components/list'
import { CLOUD_PAGE } from '@/components/shell/route'
import { subpageForRow } from './settingsSubpages'
import type { PageValues, ShownSection } from './settingsPage'

const props = defineProps<{
  /** The rows found, one section per page (`searchSections`). */
  sections: ShownSection[]
  values: Record<string, PageValues>
  query: string
}>()
const emit = defineEmits<{ open: [key: SettingKey] }>()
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
function valueOf(e: SettingEntry, page: string): string | undefined {
  const v = props.values[page]?.[e.key]?.value ?? e.default
  return v === null || v === '' ? undefined : settingValueText(e, v, { t, te })
}

const groups = computed(() =>
  props.sections.map(s => ({
    page: s.page,
    title: t(msg.page(s.page)),
    rows: s.entries.map(e => ({
      key: e.key,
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
      <ListItem
        v-for="r in g.rows"
        :key="r.key"
        :data-result-key="r.key"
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
