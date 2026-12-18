<script setup lang="ts">
// The first level on the desktop and the TV (frames r06-g07-menu-rapido-d / -t): «Salvataggi
// rapidi» with «Tutti gli slot», «Velocità» with «Imposta le velocità», «Strumenti», then the pages
// («Schermi e immagine», «Controlli», and the two the frames do not draw, kept reachable: «Audio»
// and «Cheat»). What each control does is QuickMenu.vue's.
import { computed } from 'vue'
import { Gamepad2, Monitor, Volume2, WandSparkles } from '@lucide/vue'
import type { SettingValue, SlotInfo, Speed, StateLoadBlock } from '@/emu'
import { useI18n } from '@/i18n/typed'
import { Link, LinkPlacement } from '@/design-system/components/link'
import { ListItem, ListItemTrail } from '@/design-system/components/list'
import { QuickMenuPages, QuickMenuSection } from '@/design-system/components/quick-menu'
import { ToolTile, ToolTiles, ToolTilesColumns } from '@/design-system/components/tool-tiles'
import type { MenuHints } from './hints'
import MenuSpeed from './MenuSpeed.vue'
import QuickSlots from './QuickSlots.vue'
import type { SpeedChoice } from './speedChoices'
import { toolReasons, type Tool } from './tools'
import { FocusMark, QuickMenuView, openerMark } from './view'

const props = defineProps<{
  slots: SlotInfo[]
  chosen: number
  chosenEmpty: boolean
  autoChosen: boolean
  loadBlock: StateLoadBlock | null
  saving?: boolean
  loading?: boolean
  hints: MenuHints
  choices: SpeedChoice[]
  speed: Speed
  ffOption: SettingValue | null
  slowOption: SettingValue | null
  tools: Tool[]
  /** TV: the low tools (`ed-tools--low`). */
  tv?: boolean
  /** Whether the game's emulator takes cheats (true until known). */
  cheats: boolean
}>()
const emit = defineEmits<{
  pick: [number]
  load: []
  save: []
  speed: [Speed]
  open: [QuickMenuView, Event]
  tool: [Tool, Event]
}>()

const { t } = useI18n()

const COLUMNS: Partial<Record<number, ToolTilesColumns>> = {
  3: ToolTilesColumns.Three,
  4: ToolTilesColumns.Four,
  5: ToolTilesColumns.Five,
}
const columns = computed(() => COLUMNS[props.tools.length] ?? ToolTilesColumns.Auto)
const toolNote = computed(
  () =>
    toolReasons(props.tools)
      .map(k => t(k))
      .join(' ') || undefined,
)
const moreMark = { [FocusMark.MoreSlots]: '', ...openerMark(QuickMenuView.Slots) }
</script>

<template>
  <QuickMenuSection :title="t('qm.sec.saves')">
    <template #link
      ><Link
        v-bind="moreMark"
        :placement="LinkPlacement.Standalone"
        @click="emit('open', QuickMenuView.Slots, $event)"
        >{{ t('qm.allSlots') }}</Link
      ></template
    >
    <QuickSlots
      :slots="slots"
      :chosen="chosen"
      :chosen-empty="chosenEmpty"
      :auto-chosen="autoChosen"
      :load-block="loadBlock"
      :saving="saving"
      :loading="loading"
      :hints="hints"
      @pick="s => emit('pick', s)"
      @load="emit('load')"
      @save="emit('save')"
    />
  </QuickMenuSection>
  <QuickMenuSection :title="t('qm.speedPage')">
    <template #link
      ><Link
        v-bind="openerMark(QuickMenuView.Speed)"
        :placement="LinkPlacement.Standalone"
        @click="emit('open', QuickMenuView.Speed, $event)"
        >{{ t('qm.setSpeeds') }}</Link
      ></template
    >
    <MenuSpeed
      :choices="choices"
      :speed="speed"
      :ff-option="ffOption"
      :slow-option="slowOption"
      @speed="s => emit('speed', s)"
    />
  </QuickMenuSection>
  <QuickMenuSection v-slot="{ titleId }" :title="t('qm.sec.tools')">
    <ToolTiles :columns="columns" :low="tv" :note="toolNote" :aria-labelledby="titleId">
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
  <QuickMenuPages :label="t('qm.pagesLabel')">
    <ListItem
      v-bind="openerMark(QuickMenuView.Screens)"
      :icon="Monitor"
      :title="t('qm.row.screens.name')"
      :trail="ListItemTrail.Page"
      @click="emit('open', QuickMenuView.Screens, $event)"
    />
    <ListItem
      v-bind="openerMark(QuickMenuView.Controls)"
      :icon="Gamepad2"
      :title="t('qm.row.controls.name')"
      :trail="ListItemTrail.Page"
      @click="emit('open', QuickMenuView.Controls, $event)"
    />
    <ListItem
      v-bind="openerMark(QuickMenuView.Audio)"
      :icon="Volume2"
      :title="t('qm.tab.audio')"
      :trail="ListItemTrail.Page"
      @click="emit('open', QuickMenuView.Audio, $event)"
    />
    <ListItem
      v-bind="openerMark(QuickMenuView.Cheats)"
      :icon="WandSparkles"
      :title="t('qm.cheats')"
      :sub="cheats ? undefined : t('details.cheats.unsupported')"
      :disabled="!cheats"
      :trail="ListItemTrail.Page"
      @click="emit('open', QuickMenuView.Cheats, $event)"
    />
  </QuickMenuPages>
</template>
