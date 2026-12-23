<script setup lang="ts">
// «Elimina N» under a sub-page's choices (PATTERNS «Barra d'azione fissa in fondo»): on the phone
// (upright or on its side) the action bar fixed at the bottom, the list scrolling over it: moved
// into the host's foot (STORAGE_FOOT, Settings' SettingsView) so it spans the whole width and sits
// on the Navigation, outside the page's padding; on the desktop and in TV the bar is not needed,
// the button sits right under the list. Medium·Danger, it asks first (the caller's
// StorageConfirm). With nothing chosen it stays, unavailable, and the bar's note says why.
import { inject } from 'vue'
import { Trash2 } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { ActionBar } from '@/design-system/components/action-bar'
import { Button, ButtonTone } from '@/design-system/components/button'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { STORAGE_FOOT } from './storage'

defineProps<{ label: string; none: boolean; busy: boolean }>()
const emit = defineEmits<{ press: [] }>()
const { t } = useI18n()
const { touchDensity } = useDeviceLayout()
const foot = inject(STORAGE_FOOT, null)
</script>

<template>
  <Teleport defer :to="foot ? `#${foot}` : 'body'" :disabled="!touchDensity || !foot">
    <component
      :is="touchDensity ? ActionBar : 'div'"
      v-bind="touchDensity ? { note: none ? t('storage.noneChosen') : undefined } : {}"
      :class="touchDensity ? undefined : 'flex justify-end'"
    >
      <Button
        :tone="ButtonTone.Danger"
        :icon="Trash2"
        :disabled="none || busy"
        @click="emit('press')"
      >
        {{ label }}
      </Button>
    </component>
  </Teleport>
</template>
