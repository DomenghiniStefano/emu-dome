<script setup lang="ts">
// The pause's tabs on desktop (#381): the pages one press away, in the order they are changed.
import { useI18n } from '@/i18n/typed'
import { Tabs, TabsList, TabsTrigger } from '@/design-system/components/tabs'
import { PAUSE_TABS, type QuickMenuView } from './view'

defineProps<{ view: QuickMenuView }>()
const emit = defineEmits<{ open: [QuickMenuView] }>()
const { t } = useI18n()
</script>

<template>
  <Tabs
    :model-value="view"
    class="contents"
    @update:model-value="v => emit('open', v as QuickMenuView)"
  >
    <TabsList :aria-label="t('qm.label')">
      <TabsTrigger v-for="tab in PAUSE_TABS" :key="tab.view" :value="tab.view">
        {{ t(tab.label) }}
      </TabsTrigger>
    </TabsList>
  </Tabs>
</template>
