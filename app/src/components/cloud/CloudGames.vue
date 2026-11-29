<script setup lang="ts">
// The tab «Giochi su Google Drive» (Trello #31): every game of this library or of Drive, with
// where its file is and what to do with it (useCloudGames). Read from Drive: CloudListState says
// so until the first answer, and while it is read again over the rows.
import { useI18n } from 'vue-i18n'
import { Card, CardVariant } from '@/design-system/components/card'
import RowColumns from '@/components/settings/RowColumns.vue'
import { EmptyState, EmptyStateVariant } from '@/design-system/components/empty-state'
import CloudGameRow from './CloudGameRow.vue'
import CloudListState from './CloudListState.vue'
import { cloud } from './cloudState'
import { useCloudGames } from './useCloudGames'

const { t } = useI18n()
const { busy, act, retry } = useCloudGames()
</script>

<template>
  <CloudListState
    :loaded="cloud.gamesLoaded"
    :loading="cloud.gamesLoading"
    :error="cloud.gamesError"
    :label="t('cloud.tabs.games')"
    @retry="retry"
  >
    <Card v-if="cloud.games.length" :variant="CardVariant.List">
      <RowColumns>
        <CloudGameRow
          v-for="g in cloud.games"
          :key="g.id"
          :game="g"
          :busy="busy.has(g.id)"
          @act="a => act(g, a)"
        />
      </RowColumns>
    </Card>
    <EmptyState v-else as="div" :variant="EmptyStateVariant.Card" :text="t('cloud.games.empty')" />
  </CloudListState>
</template>
