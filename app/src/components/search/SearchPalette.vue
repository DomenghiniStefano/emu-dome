<script setup lang="ts">
// X01 / X02, the search everywhere (Ridisegno 27, frames r13-x01, r13-x02, r06-x01): the design
// system's CommandPalette (its panel at the top over the veil; on the phone the whole screen
// with «Chiudi la ricerca» before the field; in TV the system's keyboard and the A / B bar). The
// results by group Giochi, Azioni, Impostazioni (searchItems.ts); nothing found: «Nessun risultato
// per «…»» with «Forse cercavi» from near misses, typos (search.ts). Before anything is typed,
// the games played last.
//
// Mounted once by App.vue, it opens over the screen registered as the search's host
// (useSearch.ts): the shell, or the quick menu over an open game. Where it is decides what can be
// chosen (searchContext.ts: a result that cannot is unavailable, its reason in its line, X05);
// the host carries the choice out once the palette has closed. In the shell a setting opens its
// page with the row lit, a game its details (Ctrl + Enter starts it), and of the actions only
// fullscreen runs. In the quick menu the game's shortcuts run, a setting opens the menu's page
// that shows it, and a game is opened in place of the one being played.
//
// Controller and keyboard: the palette's (the focus stays in the field, ↑ ↓ / the d-pad move the
// active result, A / Enter open it, B / Esc close); TV's bar names the connected controller's keys.
// The old foot «Con il controller: Y apre la ricerca» is dropped (ux-decisions 75): Y still opens it.
// Ridisegno 2 · 14 (SCHERMATE.md «13»): nothing found shows Domì with the lens (`ed-illo--search`);
// a setting chosen in the shell is remembered with its query, so Back on its page can open the
// results again (useSearch.ts `reopenResults`, called by the shell's back rule).
import { computed, nextTick, ref, watch } from 'vue'
import { CommandPalette, type PaletteItem } from '@/design-system/components/command-palette'
import { Illo, IlloScene } from '@/design-system/components/empty-state'
import { CoverSize, GameCover } from '@/design-system/components/game-cover'
import { coverOf } from '@/components/cover/coverOf'
import TvGlyph from '@/components/shell/TvGlyph.vue'
import { SHELL } from './searchContext'
import { itemId, paletteItem } from './searchItems'
import { forgetResults, rememberResults, searchHost, searchState } from './useSearch'
import { useStartKey } from './useStartKey'
import { useSearchSources, type SearchItem } from './useSearchSources'

const open = computed({
  get: () => searchState.open,
  set: now => (searchState.open = now),
})

const query = ref('')
const sources = useSearchSources(() => searchHost.value?.context() ?? SHELL)
// Opened again on its results (Back from a setting it opened, useSearch.ts `reopenResults`): the
// same query; otherwise empty.
watch(open, now => {
  if (!now) return
  forgetResults()
  query.value = searchState.query
  searchState.query = ''
  void sources.load()
})

/** What is listed; before anything is typed, the games played last; the near misses only when
 * nothing matched. */
const shown = computed<{ items: SearchItem[]; suggestions: SearchItem[] }>(() => {
  if (query.value.trim() === '') return { items: sources.recentGames.value, suggestions: [] }
  const r = sources.resultsFor(query.value)
  const items = [...r.games, ...r.actions, ...r.settings]
  return { items, suggestions: items.length ? [] : r.suggestions }
})
const items = computed(() => [
  ...shown.value.items.map(i => paletteItem(i)),
  ...shown.value.suggestions.map(i => paletteItem(i, true)),
])
const byId = computed(
  () => new Map([...shown.value.items, ...shown.value.suggestions].map(i => [itemId(i), i])),
)
/** A game's cover thumbnail, for its result's lead. */
function coverFor(item: PaletteItem) {
  const found = byId.value.get(item.id)
  return found?.kind === 'game' ? coverOf(found.game) : null
}

/** Ctrl + Enter on a game starts it (useStartKey.ts). */
const takeStart = useStartKey(open)

/** Closes, then hands the choice to the host after the dialog has put the focus back, so a page
 * the host opens takes the focus after it. */
async function choose(chosen: PaletteItem) {
  const item = byId.value.get(chosen.id)
  if (!item || item.reason !== null) return
  forgetResults()
  const withStart = takeStart()
  const host = searchHost.value
  const q = query.value
  open.value = false
  await nextTick()
  if (!host) return
  switch (item.kind) {
    case 'action':
      return host.action(item.id)
    case 'setting':
      host.setting(item.entry.key)
      // In the shell a setting's page leads back to these results (a13-001): remembered after
      // the move, which forgets any older ones.
      if (host.context() === SHELL) rememberResults(q)
      return
    case 'game':
      return host.game(item.game, withStart)
  }
}
</script>

<template>
  <CommandPalette
    v-model:open="open"
    v-model:query="query"
    :items="items"
    @open-item="item => void choose(item)"
  >
    <template #confirm-key><TvGlyph action="confirm" /></template>
    <template #back-key><TvGlyph action="back" /></template>
    <template #lead="{ item }">
      <template v-for="(cover, i) in [coverFor(item)]" :key="i">
        <GameCover v-if="cover" v-bind="cover" :size="CoverSize.Thumb" aria-hidden="true" />
      </template>
    </template>
    <!-- X02 (a13-004, a13-005, a13-010): Domì with the lens, above «Nessun risultato». -->
    <template #empty><Illo :scene="IlloScene.Search" /></template>
  </CommandPalette>
</template>
