<script setup lang="ts">
// «Giochi su Google Drive» (Trello #31): every game of this library or of Drive, with where its
// file is and what to do with it (useCloudGames). Read from Drive, so its state is always said in
// words: until the first answer one line «Leggo i giochi su Google Drive…» with a turning icon (no
// bar: nothing to measure); a first read that failed (cloudTimedOut after a minute at most) says
// why and offers «Riprova»; once read the rows, and while they are read again a small «Aggiorno
// l'elenco…» beside the title, the rows kept as they are.
import { useI18n } from 'vue-i18n'
import { LoaderCircle, RefreshCw } from '@lucide/vue'
import { Button } from '@/design-system/components/button'
import { Card, CardVariant } from '@/design-system/components/card'
import { EmptyState, EmptyStateVariant } from '@/design-system/components/empty-state'
import { Heading, HeadingVariant } from '@/design-system/components/heading'
import RowColumns from '@/components/settings/RowColumns.vue'
import { errorText } from '@/i18n/labels'
import CloudGameRow from './CloudGameRow.vue'
import { cloud } from './cloudState'
import { useCloudGames } from './useCloudGames'

const { t } = useI18n()
const { busy, act, cancel, retry } = useCloudGames()
</script>

<template>
  <section class="flex flex-col gap-8" :aria-busy="cloud.gamesLoading ? 'true' : undefined">
    <div class="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
      <Heading as="h2" :variant="HeadingVariant.Overline">{{ t('cloud.games.title') }}</Heading>
      <span
        v-if="cloud.gamesLoaded && cloud.gamesLoading"
        class="flex items-center gap-4 text-caption text-ink-muted"
        role="status"
      >
        <LoaderCircle
          class="animate-busy-spin"
          :size="14"
          :stroke-width="1.75"
          aria-hidden="true"
        />
        {{ t('cloud.games.refreshing') }}
      </span>
    </div>
    <template v-if="cloud.gamesLoaded">
      <Card v-if="cloud.games.length" :variant="CardVariant.List">
        <RowColumns>
          <CloudGameRow
            v-for="g in cloud.games"
            :key="g.id"
            :game="g"
            :busy="busy.has(g.id)"
            @act="a => act(g, a)"
            @cancel="cancel(g)"
          />
        </RowColumns>
      </Card>
      <EmptyState
        v-else
        as="div"
        :variant="EmptyStateVariant.Card"
        :text="t('cloud.games.empty')"
      />
    </template>
    <EmptyState
      v-else-if="cloud.gamesError !== null && !cloud.gamesLoading"
      as="div"
      :variant="EmptyStateVariant.Card"
      :text="errorText(cloud.gamesError)"
    >
      <Button :icon="RefreshCw" @click="retry">
        {{ t('cloud.list.retry') }}
      </Button>
    </EmptyState>
    <Card v-else class="flex-row items-center gap-8 text-ink-muted" role="status">
      <LoaderCircle class="animate-busy-spin" :size="18" :stroke-width="1.75" aria-hidden="true" />
      <span>{{ t('cloud.games.loading') }}</span>
    </Card>
  </section>
</template>
