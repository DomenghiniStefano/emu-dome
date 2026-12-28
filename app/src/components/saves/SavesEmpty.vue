<script setup lang="ts">
// E03, nothing saved yet (a08-004 … a08-006): what saves itself and how (after `saves.autoq`, with
// the quick save's combo as Kbds and, on the desktop, its keyboard key), High «Apri la Libreria»,
// Low «Importa un salvataggio…», and the formats an import reads.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Download, Library } from '@lucide/vue'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { EmptyState, IlloScene, IlloSize } from '@/design-system/components/empty-state'
import { Kbd, KbdRow } from '@/design-system/components/kbd'
import { emptyTextKey } from './savesModel'

const props = defineProps<{
  autoq: string
  /** The quick save's combo, the modifier first; empty without one. */
  combo: string[]
  /** The keyboard's key, shown on the desktop only (null elsewhere). */
  saveKey: string | null
}>()
const emit = defineEmits<{ openLibrary: []; import: [] }>()

const { t } = useI18n()
const QUICK_KEYS = {
  combo: { key: 'saves.empty.quickKeys', none: 'saves.empty.quickPad' },
  none: { key: 'saves.empty.quickMenuKey', none: 'saves.empty.quickMenu' },
} as const
const quickKey = computed(
  () => QUICK_KEYS[props.combo.length ? 'combo' : 'none'][props.saveKey ? 'key' : 'none'],
)
</script>

<template>
  <EmptyState :illo="IlloScene.Saves" :illo-size="IlloSize.Xl" :title="t('saves.empty.title')">
    <template #text>
      {{ t(emptyTextKey(autoq)) }}
      <i18n-t :keypath="quickKey" scope="global">
        <template #combo>
          <KbdRow>
            <Kbd v-for="k in combo" :key="k">{{ k }}</Kbd>
          </KbdRow>
        </template>
        <template #key>
          <Kbd>{{ saveKey }}</Kbd>
        </template>
      </i18n-t>
    </template>
    <template #actions>
      <Button
        :emphasis="ButtonEmphasis.High"
        :icon="Library"
        data-nav-initial
        @click="emit('openLibrary')"
      >
        {{ t('saves.empty.openLibrary') }}
      </Button>
      <Button :emphasis="ButtonEmphasis.Low" :icon="Download" @click="emit('import')">
        {{ t('saves.importOne') }}
      </Button>
    </template>
    <template #foot>{{ t('saves.empty.formats') }}</template>
  </EmptyState>
</template>
