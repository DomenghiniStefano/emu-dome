<script setup lang="ts">
// T14 «Avanzate»: a row per page, its summary under the name (a11-103, a11-104).
import { Badge } from '@/design-system/components/badge'
import { List, ListItem, ListItemTrail } from '@/design-system/components/list'
import { useDsTexts } from '@/design-system/lib/texts'
import { useI18n } from '@/i18n/typed'
import { msg } from '@/lib/settingsModel'
import type { NavPage } from './settingsNav'

defineProps<{ pages: readonly NavPage[] }>()
const emit = defineEmits<{ pick: [page: string] }>()
const { t } = useI18n()
const texts = useDsTexts()
</script>

<template>
  <List>
    <ListItem
      v-for="p in pages"
      :key="p.id"
      :data-settings-page="p.id"
      :title="t(msg.page(p.id))"
      :sub="p.soon ? undefined : t(msg.summary(p.id))"
      :trail="ListItemTrail.Page"
      @click="emit('pick', p.id)"
    >
      <template v-if="p.soon" #trail>
        <Badge>{{ texts.bindSoon }}</Badge>
      </template>
    </ListItem>
  </List>
</template>
