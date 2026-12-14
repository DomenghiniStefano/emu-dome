<script setup lang="ts">
// G10 «Controlli»: the controller in use, the touch controls' settings «in prova», the rows set
// for this device or this game at once (`touch.tvib`; a DS game's «Schermo sotto come touchpad»,
// #244), on a touch screen the row to the C06 touch controls editor (#29), remapping (not yet)
// and the controller shortcuts. On a touch screen with no controller the card names the touch controls and the
// shortcuts wait for a controller (#150, controlsPage.ts); the editor's row is then the first.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ChevronRight } from '@lucide/vue'
import type { Pos, SettingEntry, SettingKey, SettingRow, SettingsSchema, SettingValue } from '@/emu'
import { Card, CardVariant } from '@/design-system-legacy/components/card'
import { posName } from '@/lib/controls'
import MenuList from './MenuList.vue'
import SessionSettingRows from './SessionSettingRows.vue'
import { FocusMark } from './view'
import { controlsPageInput } from './controlsPage'

const props = defineProps<{
  /** The controller in use, null with none. */
  controller: string | null
  entries: SettingEntry[]
  rows: Record<string, SettingRow>
  schema: SettingsSchema | null
  modifier: Pos
  /** The shortcuts that have a button. */
  shortcutCount: number
  /** A touch screen: the row that opens the C06 touch controls editor (#29). */
  touch: boolean
  /** The rows set for this device at once (`touch.tvib`, #114) and their Global values. */
  deviceEntries: SettingEntry[]
  deviceRows: Record<string, SettingRow>
  /** The rows set for the open game at its Game level at once (`touch.tbpad`, #244). */
  gameEntries: SettingEntry[]
  gameRows: Record<string, SettingRow>
}>()
const emit = defineEmits<{
  set: [SettingKey, SettingValue]
  setDevice: [SettingKey, SettingValue]
  setGame: [SettingKey, SettingValue]
  shortcuts: [Event]
  touchEdit: [Event]
}>()

const { t } = useI18n()
const input = computed(() => controlsPageInput(props.touch, props.controller !== null))
const shortcutsMarks = { [FocusMark.Shortcuts]: '', [FocusMark.SubInitial]: '' }
const touchEditMarks = computed(() => ({
  [FocusMark.TouchEdit]: '',
  ...(input.value.shortcuts ? {} : { [FocusMark.SubInitial]: '' }),
}))
</script>

<template>
  <MenuList>
    <Card :variant="CardVariant.ListRow" class="gap-legacy-8">
      <span class="min-w-legacy-0 flex-1">
        <span class="block font-legacy-medium">{{ t('qm.controller') }}</span>
        <span class="block text-legacy-caption text-legacy-ink-muted">
          {{ controller ?? t(input.noController) }}
        </span>
      </span>
    </Card>
    <SessionSettingRows
      v-if="schema"
      :entries="entries"
      :rows="rows"
      :schema="schema"
      @set="(key, v) => emit('set', key, v)"
    />
    <SessionSettingRows
      v-if="schema && deviceEntries.length > 0"
      :entries="deviceEntries"
      :rows="deviceRows"
      :schema="schema"
      level="global"
      @set="(key, v) => emit('setDevice', key, v)"
    />
    <SessionSettingRows
      v-if="schema && gameEntries.length > 0"
      :entries="gameEntries"
      :rows="gameRows"
      :schema="schema"
      level="game"
      @set="(key, v) => emit('setGame', key, v)"
    />
    <Card
      v-if="touch"
      as="button"
      v-bind="touchEditMarks"
      :variant="CardVariant.ListRow"
      class="gap-legacy-8"
      @click="emit('touchEdit', $event)"
    >
      <span class="min-w-legacy-0 flex-1">
        <span class="block font-legacy-medium">{{ t('settings.touch.tedit.name') }}</span>
        <span class="block text-legacy-caption text-legacy-ink-muted">{{
          t('settings.touch.tedit.desc')
        }}</span>
      </span>
      <ChevronRight :size="16" :stroke-width="1.75" class="shrink-0" aria-hidden="true" />
    </Card>
    <Card
      as="button"
      :variant="CardVariant.ListRow"
      class="gap-legacy-8"
      disabled
      :title="t('qm.notYet')"
    >
      <span class="min-w-legacy-0 flex-1">
        <span class="block font-legacy-medium">{{ t('qm.remap') }}</span>
        <span class="block text-legacy-caption text-legacy-ink-muted">{{ t('qm.notYet') }}</span>
      </span>
      <ChevronRight :size="16" :stroke-width="1.75" class="shrink-0" aria-hidden="true" />
    </Card>
    <Card
      v-if="input.shortcuts"
      as="button"
      v-bind="shortcutsMarks"
      :variant="CardVariant.ListRow"
      class="gap-legacy-8"
      @click="emit('shortcuts', $event)"
    >
      <span class="min-w-legacy-0 flex-1">
        <span class="block font-legacy-medium">{{ t('qm.shortcuts') }}</span>
        <span class="block text-legacy-caption text-legacy-ink-muted">
          {{ t('qm.shortcutsHint', { modifier: posName('generic', modifier, false) }) }}
        </span>
      </span>
      <span class="text-legacy-ink-muted tabular-nums">{{ shortcutCount }}</span>
      <ChevronRight :size="16" :stroke-width="1.75" class="shrink-0" aria-hidden="true" />
    </Card>
  </MenuList>
</template>
