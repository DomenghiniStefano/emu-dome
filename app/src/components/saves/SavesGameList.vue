<script setup lang="ts">
// V01, the games that have saves (r08-v01): «Importa un salvataggio…» (desktop and TV; the phone
// has it in the shell's bar), the search «Cerca nei salvataggi», and one GameRow `--saves` per game
// (what it has saved and its weight; «Messo da parte» when its in-game save was set aside, E04).
// The game shown beside the list is «where you are» (`current`). A search that finds nothing says
// so (EmptyState compact), in a live region that is always there (announced when it fills).
import { useI18n } from '@/i18n/typed'
import { Download } from '@lucide/vue'
import type { GameId, LibraryGame } from '@/emu'
import { Button, ButtonSize } from '@/design-system/components/button'
import { EmptyState, EmptyStateShape } from '@/design-system/components/empty-state'
import { GameRow, GameRowKind } from '@/design-system/components/game-row'
import { Input, InputType } from '@/design-system/components/input'
import { List } from '@/design-system/components/list'
import {
  PAGE_HEAD,
  PAGE_HEAD_TITLE_ONLY,
  PAGE_TITLE,
  PAGE_TITLE_TAB,
} from '@/design-system/components/section-page/variants'
import { cn } from '@/design-system/lib/cn'
import { coverOf } from '@/components/cover/coverOf'

/** A game of the list with its line: what it has saved, and whether a save was set aside. */
export interface SavesListRow {
  game: LibraryGame
  line: string
  broken: boolean
}

defineProps<{
  /** The page's `h1`, which names the page (`aria-labelledby`). */
  titleId: string
  rows: SavesListRow[]
  /** The game shown beside the list; null while the import is, or on the phone. */
  current: GameId | null
  /** «Importa un salvataggio…» here (desktop, TV), not in the shell's bar. */
  importHere: boolean
}>()
const query = defineModel<string>('query', { required: true })
const emit = defineEmits<{ pick: [LibraryGame]; import: [] }>()

const { t } = useI18n()
</script>

<template>
  <div class="flex min-w-0 flex-col gap-(--d-saves-list-gap)">
    <!-- The page's head in the list's column (r08-v01): «Salvataggi» (the phone's is in the bar,
         TV's in its tab) and «Importa un salvataggio…». -->
    <div
      data-slot="ed-page__head"
      :class="cn(PAGE_HEAD, !importHere && PAGE_HEAD_TITLE_ONLY, 'tv:justify-end')"
    >
      <h1 :id="titleId" data-slot="ed-page__title" :class="cn(PAGE_TITLE, PAGE_TITLE_TAB)">
        {{ t('shell.saves') }}
      </h1>
      <Button v-if="importHere" :size="ButtonSize.Small" :icon="Download" @click="emit('import')">
        {{ t('saves.importOne') }}
      </Button>
    </div>
    <Input
      v-model="query"
      :type="InputType.Search"
      :aria-label="t('saves.search')"
      :placeholder="t('saves.search')"
    />
    <List v-if="rows.length">
      <GameRow
        v-for="({ game, line, broken }, i) in rows"
        :key="game.id"
        v-bind="coverOf(game)"
        :kind="GameRowKind.Saves"
        :meta="line"
        :set-aside="broken"
        :current="game.id === current"
        :data-saves-game="game.id"
        :data-nav-initial="i === 0 ? '' : undefined"
        @open="emit('pick', game)"
      />
    </List>
    <div role="status">
      <EmptyState
        v-if="!rows.length"
        :shape="EmptyStateShape.Compact"
        :title="t('saves.noResults.title', { query })"
        :text="t('saves.noResults.text')"
      />
    </div>
  </div>
</template>
