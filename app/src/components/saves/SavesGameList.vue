<script setup lang="ts">
// V01, the games that have saves: the title with «Importa…», the search, and one row per game
// (what it has saved; «Salvataggio illeggibile» when its in-game save was set aside, E04).
import { useI18n } from '@/i18n/typed'
import { Import } from '@lucide/vue'
import type { GameId, LibraryGame } from '@/emu'
import { Button } from '@/design-system-legacy/components/button'
import { SearchField } from '@/design-system-legacy/components/search-field'
import SavesGameRow from './SavesGameRow.vue'
import { Heading } from '@/design-system-legacy/components/heading'
import { Badge, BadgeVariant } from '@/design-system-legacy/components/badge'

/** A game of the list with its line: what it has saved, and whether a save was set aside. */
export interface SavesListRow {
  game: LibraryGame
  detail: string
  broken: boolean
}

defineProps<{
  rows: SavesListRow[]
  /** The game shown on the right; null while the import is. */
  current: GameId | null
  /** The phone's one column: the list alone, full width. */
  full?: boolean
}>()
const query = defineModel<string>('query', { required: true })
const emit = defineEmits<{ pick: [LibraryGame]; import: [] }>()

const { t } = useI18n()
</script>

<template>
  <aside
    :class="[
      'flex min-h-legacy-0 flex-col gap-legacy-8 overflow-auto px-legacy-8 py-legacy-12',
      full ? 'flex-1' : 'flex-none basis-legacy-game-list border-r border-legacy-line',
    ]"
    :aria-label="t('saves.games')"
  >
    <div class="flex items-center justify-between gap-legacy-8">
      <Heading as="h1">{{ t('shell.saves') }}</Heading>
      <Button :icon="Import" @click="emit('import')">{{ t('saves.import') }}</Button>
    </div>
    <SearchField v-model="query" :label="t('saves.search')" :placeholder="t('saves.search')" />
    <div class="flex flex-col gap-legacy-2">
      <SavesGameRow
        v-for="({ game, detail, broken }, i) in rows"
        :key="game.id"
        :game="game"
        :detail="detail"
        numeric
        :selected="game.id === current"
        :aria-current="game.id === current ? 'true' : undefined"
        :data-nav-initial="i === 0 ? '' : undefined"
        @click="emit('pick', game)"
      >
        <Badge v-if="broken" :variant="BadgeVariant.Warning">{{ t('saves.brokenBadge') }}</Badge>
      </SavesGameRow>
      <p v-if="rows.length === 0" class="m-legacy-0 text-legacy-caption text-legacy-ink-muted">
        {{ t('saves.noneShown') }}
      </p>
    </div>
  </aside>
</template>
