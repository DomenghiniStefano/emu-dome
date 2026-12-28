<script setup lang="ts">
// «Lento e Veloce (scorciatoie)» (SCHERMATE.md «Velocità di gioco», frames a11-049, a11-050,
// a11-002): `speed.slow` and `speed.ffval` on one SpeedSlider `range`, Lento's knob below 1×,
// Veloce's above, the stops from the two settings' options and their texts. Each knob writes its
// own setting at once; «Modificato · Ripristina» resets both (the page's `reset` per key).
import { useI18n } from '@/i18n/typed'
import type {
  SettingEntry,
  SettingKey,
  SettingLevel,
  SettingRow as SettingRowData,
  SettingValue,
} from '@/emu'
import { SettingLayout, SettingRow } from '@/design-system/components/setting-row'
import { SpeedSlider, type SpeedStop } from '@/design-system/components/slider'
import { msg } from '@/lib/settingsModel'
import { rowValue } from './settingRowModel'

const props = defineProps<{
  slow: SettingEntry
  fast: SettingEntry
  slowRow: SettingRowData | undefined
  fastRow: SettingRowData | undefined
  /** The page's level: a knob set there shows «Modificato · Ripristina». */
  level: SettingLevel
  /** «Impostazioni più usate»: the page the whole row opens, named (`ed-setting--go`). */
  go?: string
  /** The arrival from a search for either speed: the ring on the row. */
  highlighted?: boolean
}>()
const emit = defineEmits<{
  set: [key: SettingKey, value: SettingValue]
  reset: [key: SettingKey]
  go: []
}>()
const { t } = useI18n()

const stopsOf = (e: SettingEntry): SpeedStop[] =>
  e.kind.type === 'choice'
    ? e.kind.options.map(o => ({
        value: o,
        label: t(msg.option(e.key, o)),
        short: o === 'max' ? t('speed.max') : undefined,
      }))
    : []
const NORMAL: SpeedStop = { value: '1', label: t('speed.factor', { value: 1 }) }
const value = (e: SettingEntry, r: SettingRowData | undefined) => String(rowValue(e, r) ?? '')
const here = (r: SettingRowData | undefined) => r?.source === props.level
function reset() {
  if (here(props.slowRow)) emit('reset', props.slow.key)
  if (here(props.fastRow)) emit('reset', props.fast.key)
}
</script>

<template>
  <SettingRow
    :data-setting-key="fast.key"
    :data-setting-keys="`${slow.key} ${fast.key}`"
    :highlighted="highlighted"
    :layout="SettingLayout.Under"
    :title="t('settingsUi.speedRange.name')"
    :desc="t('settingsUi.speedRange.desc')"
    :modified="here(slowRow) || here(fastRow)"
    :go="go"
    @reset="reset"
    @go="emit('go')"
  >
    <SpeedSlider
      range
      :slow-stops="stopsOf(slow)"
      :normal="NORMAL"
      :fast-stops="stopsOf(fast)"
      :slow="value(slow, slowRow)"
      :fast="value(fast, fastRow)"
      @update:slow="v => emit('set', slow.key, v)"
      @update:fast="v => emit('set', fast.key, v)"
    />
  </SettingRow>
</template>
