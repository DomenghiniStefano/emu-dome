<script setup lang="ts">
// G16 «Velocità» (frames r06-g16-velocita-d / -p / -t): fast forward, slow motion and the sound in
// fast forward «in prova», then where else they are. On the phone the three speeds come first: the
// first level has no Segmented there.
import { useI18n } from '@/i18n/typed'
import type { SettingEntry, SettingKey, SettingRow, SettingsSchema, SettingValue } from '@/emu'
import { FieldNote } from '@/design-system/components/field'
import MenuList from './MenuList.vue'
import SessionSettingRows from './SessionSettingRows.vue'
import { FocusMark } from './view'

defineProps<{
  entries: SettingEntry[]
  rows: Record<string, SettingRow>
  schema: SettingsSchema | null
}>()
const emit = defineEmits<{ set: [SettingKey, SettingValue] }>()

const { t } = useI18n()
const initial = { [FocusMark.SubInitial]: '' }
</script>

<template>
  <slot />
  <MenuList v-bind="$slots.default ? {} : initial">
    <SessionSettingRows
      v-if="schema"
      :entries="entries"
      :rows="rows"
      :schema="schema"
      @set="(key, v) => emit('set', key, v)"
    />
  </MenuList>
  <FieldNote>{{ t('qm.speedsAlsoIn') }}</FieldNote>
</template>
