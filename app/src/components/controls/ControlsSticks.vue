<script setup lang="ts">
// C04 «Stick e grilletti» (Screens r09-c04-stick-grilletti-e-vibrazione-d / -p): the `pad.*` rows
// of sticks, triggers and menus, as settings rows at «Tutti i giochi» (the same rows as the
// Settings pages: their row is card 24's), and the live stick: the dashed circle is the dead zone,
// the dot the stick's position now. They take effect at once: the controller thread reloads them
// on `settings://changed`.
import { computed } from 'vue'
import { useI18n, type MessageKey } from '@/i18n/typed'
import { type PadState, type SettingEntry, type SettingRow, type SettingsSchema } from '@/emu'
import { isShown } from '@/lib/settingsModel'
import type { CaptureDevice } from '@/lib/controls'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List } from '@/design-system/components/list'
import SettingRowView from '@/components/settings/SettingRow.vue'
import LiveStick from './LiveStick.vue'
import { axisUnit } from './stick'
import { useErrorSink } from '@/composables/useToasts'
import { useGlobalSettings } from './useGlobalSettings'

const props = defineProps<{
  device: CaptureDevice
  states: PadState[]
  schema: SettingsSchema
  globalRows: Record<string, SettingRow>
}>()
const { t } = useI18n()
const settings = useGlobalSettings(useErrorSink())

const GROUPS: { id: 'sticks' | 'menus'; title: MessageKey; keys: string[] }[] = [
  {
    id: 'sticks',
    title: 'controls.tab.sticks',
    keys: ['pad.dead', 'pad.stickdpad', 'pad.trig', 'pad.rumble'],
  },
  { id: 'menus', title: 'controls.menus', keys: ['pad.confirm', 'pad.repeat'] },
]
const groups = computed(() =>
  GROUPS.map(g => ({
    id: g.id,
    title: g.title,
    entries: g.keys
      .map(k => props.schema.entries.find(e => e.key === k))
      .filter((e): e is SettingEntry => !!e && isShown(e, props.schema)),
  })),
)

// ---- Live stick ----
const dead = computed(() => Number(props.globalRows['pad.dead']?.value ?? 15))
const axes = computed(() => {
  const id = props.device.kind === 'pad' ? props.device.id : null
  return props.states.find(s => s.id === id)?.axes
})
</script>

<template>
  <div class="flex flex-col gap-(--d-block-gap)">
    <LabelledBlock v-for="g in groups" :key="g.id" :title="t(g.title)">
      <List>
        <SettingRowView
          v-for="e in g.entries"
          :key="e.key"
          :entry="e"
          :row="globalRows[e.key]"
          :schema="schema"
          level="global"
          :level-name="() => t('settingsUi.scope.global')"
          :scoped="false"
          @set="v => settings.set(e.key, v)"
          @reset="settings.reset(e.key)"
        />
      </List>
    </LabelledBlock>

    <LiveStick :x="axisUnit(axes?.[0])" :y="axisUnit(axes?.[1])" :dead="dead" />
  </div>
</template>
