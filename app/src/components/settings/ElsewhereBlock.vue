<script setup lang="ts">
// «Altrove» (a11-008, a11-048): a row leading to the page a setting moved to, ↗ at its end; the
// block's title is for screen readers only.
import { useI18n } from '@/i18n/typed'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List, ListItem, ListItemTrail } from '@/design-system/components/list'
import type { Elsewhere } from './settingsPage'

defineProps<{ to: Elsewhere }>()
const emit = defineEmits<{ pick: [page: string] }>()
const { t } = useI18n()
</script>

<template>
  <LabelledBlock :title="t('settingsUi.elsewhere.title')" hide-title>
    <List>
      <ListItem
        :title="t(to.title)"
        :sub="t(to.sub)"
        :trail="ListItemTrail.Jump"
        @click="emit('pick', to.to)"
      />
    </List>
  </LabelledBlock>
</template>
