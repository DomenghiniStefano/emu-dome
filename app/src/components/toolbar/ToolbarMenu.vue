<script setup lang="ts">
// The toolbar's options (#245), opened by a right-click at the pointer: where the bar sits (four
// edges), when it shows (three modes), «Blocca la barra», and «Strumenti sulla barra», one entry
// per tool that pins it on the bar or leaves it under «Altro». Values to set together, worth at
// once: the Kit's Popover, its body as «Ordina e filtra»'s (GroupLabels, a Segmented, a
// RadioGroup, Checkboxes). Never takes the focus from the game by itself: the panel is the
// interface's while it is open, as the quick menu is (the layer pauses the game), and closing gives
// the focus back to nobody.
import { computed, useTemplateRef } from 'vue'
import { useI18n } from '@/i18n/typed'
import { PanelBottom, PanelLeft, PanelRight, PanelTop } from '@lucide/vue'
import { uiZoom } from '@/lib/appearance'
import { Checkbox } from '@/design-system/components/checkbox'
import { FieldNote } from '@/design-system/components/field'
import { GroupLabel, Popover } from '@/design-system/components/popover'
import { RadioGroup, RadioGroupItem } from '@/design-system/components/radio-group'
import { Segmented, SegmentedItem } from '@/design-system/components/segmented'
import { EDGES, MODES, isEdge, isMode, type Edge, type Mode } from './toolbarGeometry'
import type { ToolId } from './toolbarTools'
import type { ToolView } from './useToolbarTools'

const props = defineProps<{
  /** Where the pointer was (window px), or null while closed. */
  at: { x: number; y: number } | null
  edge: Edge
  mode: Mode
  locked: boolean
  tools: ToolView[]
  pins: readonly ToolId[]
}>()
const emit = defineEmits<{
  close: []
  edge: [Edge]
  mode: [Mode]
  lock: [boolean]
  pin: [id: ToolId, on: boolean]
}>()
const { t } = useI18n()

const open = computed({
  get: () => props.at !== null,
  set: o => o || emit('close'),
})
const point = useTemplateRef<HTMLElement>('point')
/** The invisible point the panel hangs from, in the zoomed page's CSS px. */
const place = computed(() => ({
  left: `${(props.at?.x ?? 0) / uiZoom.value}px`,
  top: `${(props.at?.y ?? 0) / uiZoom.value}px`,
}))

const edgeModel = computed({
  get: () => props.edge,
  set: v => isEdge(v) && emit('edge', v),
})
const modeModel = computed({
  get: () => props.mode,
  set: v => isMode(v) && emit('mode', v),
})
const EDGE_ICON = {
  top: PanelTop,
  bottom: PanelBottom,
  left: PanelLeft,
  right: PanelRight,
} as const
</script>

<template>
  <span ref="point" class="pointer-events-none invisible fixed size-1" :style="place" />
  <Popover v-model:open="open" :opener="point" :title="t('toolbar.menu.label')">
    <GroupLabel>{{ t('toolbar.menu.position') }}</GroupLabel>
    <Segmented v-model="edgeModel" :label="t('toolbar.menu.position')" block>
      <SegmentedItem
        v-for="e in EDGES"
        :key="e"
        :value="e"
        :icon="EDGE_ICON[e]"
        :label="t(`toolbar.menu.edge.${e}`)"
      />
    </Segmented>
    <GroupLabel>{{ t('toolbar.menu.when') }}</GroupLabel>
    <RadioGroup v-model="modeModel" :label="t('toolbar.menu.when')">
      <RadioGroupItem v-for="m in MODES" :key="m" :value="m">{{
        t(`toolbar.menu.mode.${m}`)
      }}</RadioGroupItem>
    </RadioGroup>
    <GroupLabel>{{ t('toolbar.label') }}</GroupLabel>
    <Checkbox :model-value="locked" @update:model-value="v => emit('lock', v)">{{
      t('toolbar.menu.lock')
    }}</Checkbox>
    <GroupLabel>{{ t('toolbar.menu.tools') }}</GroupLabel>
    <Checkbox
      v-for="tool in tools"
      :key="tool.id"
      :model-value="pins.includes(tool.id)"
      @update:model-value="v => emit('pin', tool.id, v)"
      >{{ tool.name }}</Checkbox
    >
    <FieldNote>{{ t('toolbar.menu.toolsHint') }}</FieldNote>
  </Popover>
</template>
