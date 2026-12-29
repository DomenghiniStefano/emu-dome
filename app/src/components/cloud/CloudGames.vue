<script setup lang="ts">
// The list of «Giochi su Google Drive» (#190; frames r10-y02): every game, here or on Google Drive, in one list
// by place then title (cloudGames.ts), each row with where its file is and its action
// (CloudGameRow). Over the list, as the old list had them (not in the frames): the search field
// and the console Chips as the library draws them (Kit «Chip»: several on, none on is every
// console; the short names on the phone), a chip whose console left the list going off by itself.
// The list is the shared one (cloudState.ts), joined with the library as it is now (a game added
// or removed since the read shows at once, without asking Drive). Its state is always said: until
// the first answer an indeterminate bar «Lettura dei giochi su Google Drive…»; a first read that
// failed (cloudTimedOut after a minute at most) says why with «Riprova»; nothing anywhere, an
// empty state; nothing matching, what to change. «Aggiorna» (icon and words: a phone has no
// tooltip) under the list reads Drive again and turns meanwhile, the rows staying.
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from '@/i18n/typed'
import { RefreshCw } from '@lucide/vue'
import type { ConsoleId, GameId } from '@/emu'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Chip, ChipRow } from '@/design-system/components/chip'
import { EmptyState, EmptyStateShape } from '@/design-system/components/empty-state'
import { Input, InputType } from '@/design-system/components/input'
import { List } from '@/design-system/components/list'
import { Progress } from '@/design-system/components/progress'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useItemFocusKept } from '@/composables/useItemFocusKept'
import { consoleChips } from '@/components/library/libraryView'
import { errorText } from '@/i18n/labels'
import { library } from '@/lib/library'
import CloudGameRow from './CloudGameRow.vue'
import { cloudRows, filterGames, rowAction, rowMenu, withLibrary } from './cloudGames'
import { cloud } from './cloudState'
import { useCloudGames } from './useCloudGames'
import { GAMES, GAMES_FILTER, GAMES_REFRESH, GAMES_SEARCH } from './variants'

defineProps<{ choosing: GameId | null }>()
const emit = defineEmits<{ choose: [GameId] }>()
const { t } = useI18n()
const { touchDensity } = useDeviceLayout()
const { busy, act, cancel, refresh } = useCloudGames()

const games = computed(() => withLibrary(cloud.games, library.games))
const chips = computed(() => consoleChips(games.value))
const chosen = ref<ConsoleId[]>([])
const query = ref('')
// A row moves and its control gives way to another once its file went up or down.
useItemFocusKept(useTemplateRef<HTMLElement>('page'), 'data-cloud-game')
/** The chips on whose console is still in the list. */
const on = computed(() => chosen.value.filter(c => chips.value.some(x => x.id === c)))
function turn(c: ConsoleId, v: boolean) {
  chosen.value = v ? [...on.value, c] : on.value.filter(x => x !== c)
}

const rows = computed(() => cloudRows(filterGames(games.value, on.value, query.value)))
/** The first focus: the first row with a control, else «Aggiorna»; never the search field, which
 * would raise the phone's keyboard on opening. */
const firstRow = computed(
  () => rows.value.find(g => rowAction(g) !== null || rowMenu(g).length > 0)?.id,
)
</script>

<template>
  <div ref="page" :class="GAMES" :aria-busy="cloud.gamesLoading ? 'true' : undefined">
    <template v-if="cloud.gamesLoaded">
      <div v-if="games.length" :class="GAMES_FILTER">
        <Input
          v-model="query"
          :type="InputType.Search"
          :class="GAMES_SEARCH"
          :aria-label="t('cloud.games.search')"
          :placeholder="t('cloud.games.search')"
        />
        <ChipRow v-if="chips.length > 1" role="group" :aria-label="t('library.filterConsole')">
          <Chip
            v-for="c in chips"
            :key="c.id"
            :count="c.count"
            :model-value="on.includes(c.id)"
            @update:model-value="(v: boolean) => turn(c.id, v)"
            >{{ t(`${touchDensity ? 'consoleShort' : 'console'}.${c.id}`) }}</Chip
          >
        </ChipRow>
      </div>
      <List v-if="rows.length">
        <CloudGameRow
          v-for="g in rows"
          :key="g.id"
          :data-cloud-game="g.id"
          :game="g"
          :first="g.id === firstRow"
          :busy="busy(g.id)"
          :choosing="choosing === g.id"
          @act="a => act(g.id, g.title, a)"
          @cancel="cancel(g.id)"
          @choose="emit('choose', g.id)"
        />
      </List>
      <EmptyState
        v-else-if="games.length"
        :shape="EmptyStateShape.Compact"
        :title="t('cloud.games.noMatch.title')"
        :text="t('cloud.games.noMatch.text')"
      />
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
        :data-nav-initial="firstRow ? undefined : ''"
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
