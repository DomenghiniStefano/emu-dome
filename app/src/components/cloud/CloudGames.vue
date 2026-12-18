<script setup lang="ts">
// The Cloud's «Giochi» tab (#190; frames r10-y02): every game, here or on Google Drive, in one list
// by title (cloudGames.ts), each row with where its file is and its action (CloudGameRow). The list
// is the shared one (cloudState.ts), joined with the library as it is now (a game added or removed
// since the read shows at once, without asking Drive). Its state is always said: until the first
// answer an indeterminate bar «Lettura dei giochi su Google Drive…»; a first read that failed
// (cloudTimedOut after a minute at most) says why with «Riprova»; nothing anywhere, an empty
// state. «Aggiorna» (icon and words: a phone has no tooltip) under the list reads Drive again and
// turns meanwhile, the rows staying.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { RefreshCw } from '@lucide/vue'
import type { GameId } from '@/emu'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { EmptyState, EmptyStateShape } from '@/design-system/components/empty-state'
import { List } from '@/design-system/components/list'
import { Progress } from '@/design-system/components/progress'
import { errorText } from '@/i18n/labels'
import { library } from '@/lib/library'
import CloudGameRow from './CloudGameRow.vue'
import { cloudRows, withLibrary } from './cloudGames'
import { cloud } from './cloudState'
import { useCloudGames } from './useCloudGames'
import { GAMES, GAMES_REFRESH } from './variants'

defineProps<{ choosing: GameId | null }>()
const emit = defineEmits<{ choose: [GameId] }>()
const { t } = useI18n()
const { busy, act, cancel, refresh } = useCloudGames()

const rows = computed(() => cloudRows(withLibrary(cloud.games, library.games)))
</script>

<template>
  <div :class="GAMES" :aria-busy="cloud.gamesLoading ? 'true' : undefined">
    <template v-if="cloud.gamesLoaded">
      <List v-if="rows.length">
        <CloudGameRow
          v-for="g in rows"
          :key="g.id"
          :game="g"
          :busy="busy(g.id)"
          :choosing="choosing === g.id"
          @act="a => act(g.id, g.title, a)"
          @cancel="cancel(g.id)"
          @choose="emit('choose', g.id)"
        />
      </List>
      <EmptyState
        v-else
        :shape="EmptyStateShape.Compact"
        :title="t('cloud.games.empty.title')"
        :text="t('cloud.games.empty.text')"
      />
      <Button
        :class="GAMES_REFRESH"
        :emphasis="ButtonEmphasis.Low"
        :size="ButtonSize.Small"
        :icon="RefreshCw"
        :busy="cloud.gamesLoading"
        @click="refresh"
        >{{ t('cloud.games.refresh') }}</Button
      >
    </template>
    <EmptyState
      v-else-if="cloud.gamesError !== null && !cloud.gamesLoading"
      :shape="EmptyStateShape.Compact"
      :title="t('cloud.games.failed')"
      :text="errorText(cloud.gamesError)"
    >
      <template #actions>
        <Button :icon="RefreshCw" @click="refresh">{{ t('cloud.list.retry') }}</Button>
      </template>
    </EmptyState>
    <Progress v-else :label="t('cloud.games.loading')" />
  </div>
</template>
