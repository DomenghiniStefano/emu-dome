<script setup lang="ts">
// The pause's tabs on desktop (#381): the pages one press away, in the order they are changed.
import { useI18n } from '@/i18n/typed'
import { Tabs, TabsList, TabsSize, TabsTrigger } from '@/design-system-legacy/components/tabs'
import type { MessageKey } from '@/i18n/typed'
import type { QuickMenuView } from './view'

defineProps<{
  view: QuickMenuView
  tabs: { view: QuickMenuView; label: MessageKey }[]
  /** The phone: the tabs share the row's width at the touch target's height. */
  touch?: boolean
}>()
const emit = defineEmits<{ open: [QuickMenuView] }>()
const { t } = useI18n()
</script>

<template>
  <Tabs
    :model-value="view"
    :size="touch ? TabsSize.Large : TabsSize.Default"
    class="contents"
    @update:model-value="v => emit('open', v as QuickMenuView)"
  >
    <TabsList :aria-label="t('qm.label')">
      <TabsTrigger v-for="tab in tabs" :key="tab.view" :value="tab.view">
        {{ t(tab.label) }}
      </TabsTrigger>
    </TabsList>
  </Tabs>
</template>
