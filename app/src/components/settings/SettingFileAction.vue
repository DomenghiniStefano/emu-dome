<script setup lang="ts">
// The button of a file or action row («Scegli un file…», «Esporta…»; Screens r11 «Effetti schermo»,
// «BIOS e firmware»: a small Medium with its icon). Before it, a file row says which file is
// chosen, or that none is: a file's name is never cut, it wraps. It goes in the Kit SettingRow's
// control slot (`SettingLayout.Action`: beside the name, under it on the phone), which fades it
// while the row is locked or «Prossimamente». Its icon is the row's kind's (rowActionIcon.ts, #104).
import type { Component } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Button, ButtonSize } from '@/design-system/components/button'

defineProps<{
  text: string
  icon?: Component
  /** «crt.slangp», «Nessun file scelto», or '' to show nothing. */
  fileState: string
  /** No backend yet: unavailable, the reason on hover. */
  notYet: boolean
  disabled: boolean
  /** The row's action or picker is running: its button turns. */
  loading?: boolean
  /** The ids that say which row the button is of (several rows have the same words on it). */
  describedby?: string
  /** A row beside its name on the phone too (Screens r11 «Effetti schermo» -p): the chosen file's
   * name goes in the button in place of its words, cut to its width, whole on hover; no line
   * before it. */
  inButton?: string
}>()
const emit = defineEmits<{ choose: [] }>()
const { t } = useI18n()
</script>

<template>
  <span
    v-if="fileState && inButton === undefined"
    class="min-w-0 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal wrap-anywhere text-ink-muted tv:font-medium"
    >{{ fileState }}</span
  >
  <Button
    v-if="text"
    :size="ButtonSize.Small"
    :icon="icon"
    :disabled="disabled || notYet"
    :busy="loading"
    :title="notYet ? t('settingsUi.notYet') : inButton || undefined"
    :shrink="inButton !== undefined"
    :aria-describedby="describedby"
    @click="emit('choose')"
  >
    <span v-if="inButton" class="truncate">{{ inButton }}</span>
    <template v-else>{{ text }}</template>
  </Button>
</template>
