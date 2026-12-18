<script setup lang="ts">
// «Tutti gli slot»'s last row (frames r06-g08-tutti-gli-slot-*): the in-game save's backups live in
// Saves (V04), with the game closed, so the row is unavailable here and says where they are.
import { ArchiveRestore } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { Unavailable } from '@/design-system/components/field'
import { ListItem, ListItemTrail } from '@/design-system/components/list'
import { QuickMenuPages } from '@/design-system/components/quick-menu'

const { t } = useI18n()
</script>

<template>
  <Unavailable v-slot="{ reasonId }" :reason="t('qm.backupNotHere')">
    <QuickMenuPages>
      <!-- no-action: unavailable here, its reason under it -->
      <ListItem
        :icon="ArchiveRestore"
        :title="t('qm.backup')"
        :trail="ListItemTrail.Page"
        disabled
        :aria-describedby="reasonId"
      />
    </QuickMenuPages>
  </Unavailable>
</template>
