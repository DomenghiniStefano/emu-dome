<script setup lang="ts">
// C04 «Stick e grilletti» (package a09-013 phone, a09-014 desktop): the `pad.*` rows of the sticks
// and triggers, as settings rows at «Tutti i giochi» (the same rows as the Settings pages), in one
// list with no title of its own (the page's title says it); «Nei menu di EmuDome» moved to the hub.
// Kept from before the redesign, not drawn in the frames: the live stick (the dashed circle is the
// dead zone, the dot the stick's position now). They take effect at once: the controller thread
// reloads them on `settings://changed`.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { type PadState, type SettingEntry, type SettingRow, type SettingsSchema } from '@/emu'
import { isShown } from '@/lib/settingsModel'
import type { CaptureDevice } from '@/lib/controls'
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

const KEYS = ['pad.dead', 'pad.stickdpad', 'pad.trig', 'pad.rumble']
const entries = computed(() =>
  KEYS.map(k => props.schema.entries.find(e => e.key === k)).filter(
    (e): e is SettingEntry => !!e && isShown(e, props.schema),
  ),
)

// ---- Live stick ----
const dead = computed(() => Number(props.globalRows['pad.dead']?.value ?? 15))
const axes = computed(() => {
  const id = props.device.kind === 'pad' ? props.device.id : null
  return props.states.find(s => s.id === id)?.axes
})
</script>

<template>
  <!-- data-controls-first: the page's first focus is its first control (ControlsView). -->
  <div data-controls-first class="flex flex-col gap-(--d-block-gap)">
    <List>
      <SettingRowView
        v-for="e in entries"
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

    <LiveStick :x="axisUnit(axes?.[0])" :y="axisUnit(axes?.[1])" :dead="dead" />
  </div>
</template>
