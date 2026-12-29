<script setup lang="ts">
// Choice cards with a preview (Kit «Card», choice; Screens r11 «Sfondo ai lati del gioco»): a
// single choice (`choice`, style `cards`, a ChoiceGroup: the d-pad moves the focus, A chooses), or
// presets that each apply a bundle and are never chosen (`apply`: a card asks for its preset, the
// row opens the confirmation). A choice has five columns on the desk and in TV (more options wrap,
// Screens r11 «Effetto schermo»), presets one column each; two on the phone. An option not
// available yet is faded and says so.
import { RadioGroupItem } from 'reka-ui'
import { useI18n } from '@/i18n/typed'
import { ChoiceCard, ChoiceGroup } from '@/design-system/components/card'
import { cardPreview } from './settingRowModel'
import type { RowOption } from './useSettingRow'

defineProps<{
  settingKey: string
  options: RowOption[]
  /** Presets (`apply`): each card applies a bundle, nothing is ever chosen. */
  apply: boolean
  /** The chosen option (a single choice). */
  value: string
  /** The thumbnail of the chosen background image, for «Immagine tua» (`video.surround`). */
  imageUrl?: string | null
  /** The row's title (SettingRow's slot), naming the group. */
  labelledby?: string
  describedby?: string
  disabled: boolean
  /** Why no card can be chosen, said on each (a single choice). */
  why?: string
}>()
const emit = defineEmits<{ set: [string]; apply: [string] }>()
const { t } = useI18n()

function cardDesc(o: RowOption): string | undefined {
  const text = o.notYet ? `${o.desc} ${t('settingsUi.notYet')}`.trim() : o.desc
  return text || undefined
}
</script>

<template>
  <!-- Presets: one column per option on the desk and in TV; a choice: the frame's
       `repeat(5, 1fr)`. Two on the phone (`repeat(2, 1fr)`). -->
  <div
    v-if="apply"
    role="group"
    :aria-labelledby="labelledby"
    :aria-describedby="describedby"
    class="grid w-full auto-cols-fr grid-flow-col gap-3 touch:grid-flow-row touch:grid-cols-2"
  >
    <ChoiceCard
      v-for="(o, i) in options"
      :key="o.id"
      :title="o.text"
      :text="cardDesc(o)"
      aria-haspopup="dialog"
      :disabled="disabled || o.notYet"
      @click="emit('apply', o.id)"
    >
      <template #media>
        <span
          class="block size-full"
          aria-hidden="true"
          :style="{ background: cardPreview(settingKey, o.id, i, imageUrl) }"
        ></span>
      </template>
    </ChoiceCard>
  </div>
  <ChoiceGroup
    v-else
    :model-value="value"
    :aria-labelledby="labelledby"
    :aria-describedby="describedby"
    class="grid w-full grid-cols-5 gap-3 touch:grid-cols-2 qm-drawer-desk:grid-cols-1"
    @update:model-value="v => typeof v === 'string' && emit('set', v)"
  >
    <RadioGroupItem
      v-for="(o, i) in options"
      :key="o.id"
      :value="o.id"
      :disabled="disabled || o.notYet || !!o.why"
      as-child
    >
      <ChoiceCard :title="o.text" :text="cardDesc(o)" :why="why">
        <template #media>
          <span
            class="block size-full"
            aria-hidden="true"
            :style="{ background: cardPreview(settingKey, o.id, i, imageUrl) }"
          ></span>
        </template>
      </ChoiceCard>
    </RadioGroupItem>
  </ChoiceGroup>
</template>
