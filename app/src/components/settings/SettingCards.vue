<script setup lang="ts">
// Choice cards with a preview: a single choice (`choice`, style `cards`), or presets that each
// apply a bundle and are never selected (`apply`: a card asks to apply its preset, the row opens
// the confirmation). An option shown but not available yet is faded and says so.
import { useI18n } from '@/i18n/typed'
import { Card, CardDescription, CardVariant } from '@/design-system-legacy/components/card'
import { cardPreview } from './settingRowModel'
import type { RowOption } from './useSettingRow'

defineProps<{
  settingKey: string
  label: string
  options: RowOption[]
  /** Presets (`apply`): each card applies a bundle, nothing is ever selected. */
  apply: boolean
  /** The chosen option (a single choice). */
  value: string
  /** The thumbnail of the chosen background image, for «Immagine tua» (`video.surround`). */
  imageUrl?: string | null
  disabled: boolean
  /** The whole row has no backend yet: every card says so on hover. */
  notYet: boolean
}>()
const emit = defineEmits<{ set: [string]; apply: [string] }>()
const { t } = useI18n()

function cardDesc(o: RowOption): string {
  return o.notYet ? `${o.desc} ${t('settingsUi.notYet')}`.trim() : o.desc
}
</script>

<template>
  <div
    class="grid grid-cols-[repeat(auto-fit,minmax(var(--spacing-legacy-card-min),1fr))] gap-legacy-8"
    :class="{ 'opacity-legacy-locked': disabled }"
    :role="apply ? 'group' : 'radiogroup'"
    :aria-label="label"
  >
    <Card
      v-for="(o, i) in options"
      :key="o.id"
      as="button"
      :variant="CardVariant.Raised"
      :selected="!apply && o.id === value"
      class="gap-legacy-4 disabled:cursor-not-allowed"
      :class="{ 'opacity-legacy-locked': o.notYet }"
      :role="apply ? undefined : 'radio'"
      :aria-checked="apply ? undefined : o.id === value"
      :disabled="disabled || o.notYet"
      :aria-haspopup="apply ? 'dialog' : undefined"
      :title="o.notYet || (apply && notYet) ? t('settingsUi.notYet') : undefined"
      @click="apply ? emit('apply', o.id) : emit('set', o.id)"
    >
      <span
        class="block h-legacy-thumb rounded-legacy-control border border-legacy-line"
        aria-hidden="true"
        :style="{ background: cardPreview(settingKey, o.id, i, imageUrl) }"
      ></span>
      <span class="font-legacy-semibold">{{ o.text }}</span>
      <CardDescription v-if="o.desc || o.notYet">{{ cardDesc(o) }}</CardDescription>
    </Card>
  </div>
</template>
