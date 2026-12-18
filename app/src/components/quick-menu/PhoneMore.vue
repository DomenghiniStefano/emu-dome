<script setup lang="ts">
// The phone quick menu's second level, «Altro» (frames r06-g07-altro-p / -l): «Tutti gli slot» and
// «Velocità» with their value, the tools (a DS or 3DS game's tiles; elsewhere «Cattura schermata»
// is a row), the pages, then a line and «Riavvia il gioco». The rows are phoneMenu.ts's, the tiles
// tools.ts's; what each does is QuickMenu.vue's.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ListItem, ListItemTrail } from '@/design-system/components/list'
import {
  QuickMenuPages,
  QuickMenuSection,
  QuickMenuSep,
} from '@/design-system/components/quick-menu'
import { ToolTile, ToolTiles, ToolTilesColumns } from '@/design-system/components/tool-tiles'
import type { MoreId, MoreRow, MoreRows } from './phoneMenu'
import { toolReasons, type Tool } from './tools'
import { FocusMark, openerMark } from './view'

const props = defineProps<{
  rows: MoreRows
  /** A DS or 3DS game's tools (Cattura, Scambia, Coperchio); none elsewhere. */
  tools: Tool[]
  /** The value a row shows before its chevron, by row. */
  values: Partial<Record<MoreId, string>>
}>()
const emit = defineEmits<{ run: [MoreRow, Event]; tool: [Tool, Event] }>()

const { t } = useI18n()
const firstMark = { [FocusMark.SubInitial]: '' }
/** The phone has no tooltip: why a tool cannot be used is written under the tiles. */
const toolNote = computed(
  () =>
    toolReasons(props.tools)
      .map(k => t(k))
      .join(' ') || undefined,
)
</script>

<template>
  <QuickMenuPages :label="t('qm.moreLabel')">
    <ListItem
      v-for="(r, i) in rows.head"
      :key="r.id"
      v-bind="{ ...openerMark(r.id), ...(i === 0 ? firstMark : {}) }"
      :icon="r.icon"
      :title="t(r.label)"
      :value="values[r.id]"
      :trail="r.page ? ListItemTrail.Page : ListItemTrail.None"
      @click="emit('run', r, $event)"
    />
  </QuickMenuPages>
  <QuickMenuSection v-if="tools.length" v-slot="{ titleId }" :title="t('qm.sec.tools')">
    <ToolTiles :columns="ToolTilesColumns.Three" :note="toolNote" :aria-labelledby="titleId">
      <ToolTile
        v-for="tool in tools"
        :key="tool.id"
        v-bind="openerMark(tool.id)"
        :icon="tool.icon"
        :label="t(tool.label)"
        :pressed="tool.pressed"
        :disabled="!tool.available"
        @click="emit('tool', tool, $event)"
      />
    </ToolTiles>
  </QuickMenuSection>
  <QuickMenuPages>
    <ListItem
      v-for="r in rows.pages"
      :key="r.id"
      v-bind="openerMark(r.id)"
      :icon="r.icon"
      :title="t(r.label)"
      :sub="r.disabled && r.why ? t(r.why) : undefined"
      :disabled="r.disabled"
      :trail="ListItemTrail.Page"
      @click="emit('run', r, $event)"
    />
  </QuickMenuPages>
  <QuickMenuSep />
  <QuickMenuPages>
    <ListItem
      v-bind="openerMark(rows.restart.id)"
      :icon="rows.restart.icon"
      :title="t(rows.restart.label)"
      @click="emit('run', rows.restart, $event)"
    />
  </QuickMenuPages>
</template>
