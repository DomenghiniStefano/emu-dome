<script setup lang="ts">
// X01 / X02, the search everywhere (mockup «Ricerca e notifiche», approved 2026-11-21): a thick
// glass panel near the top of the window, over a scrim (on the phone the whole screen, clear of
// the system's bars and the camera, with «back» before the field, #214); the field on top, the results grouped
// Azioni / Impostazioni / Giochi, the hints at the bottom. Nothing found: «Nessun risultato per
// «…»» with «Forse cercavi:» from near misses, typos (search.ts).
//
// Mounted once by App.vue, it opens over the screen registered as the search's host
// (useSearch.ts): the shell, or the quick menu over an open game. Where it is decides what can be
// chosen (searchContext.ts: a result that cannot carries the reason, X05); the host carries the
// choice out once the palette has closed. In the shell a setting opens its page with the row lit,
// a game its details (Ctrl + Enter starts it), and of the actions only fullscreen runs. In the
// quick menu the game's shortcuts run, a setting opens the menu's page that shows it, and a game
// is opened in place of the one being played. Enter in the field chooses the first result that
// can be chosen.
//
// Controller and keyboard: the Dialog's nav scope; the field takes the first focus, ↑ ↓ (the
// d-pad) move between the field and the results, A / Enter choose, B / Esc close. Typing while a
// result has the focus goes on in the field. Before anything is typed, the games played last.
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ArrowLeft, Search } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogSize,
  DialogTitle,
} from '@/design-system-legacy/components/dialog'
import { Input, InputVariant } from '@/design-system-legacy/components/input'
import { Kbd } from '@/design-system-legacy/components/kbd'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import SearchResult from './SearchResult.vue'
import { SHELL } from './searchContext'
import { searchHost, searchState } from './useSearch'
import { useSearchSources, type SearchItem } from './useSearchSources'

const { t } = useI18n()
/** The phone (#214): the whole screen, and the way back before the field instead of the lens. */
const layout = useDeviceLayout()
const open = computed({
  get: () => searchState.open,
  set: now => (searchState.open = now),
})

const query = ref('')
const sources = useSearchSources(() => searchHost.value?.context() ?? SHELL)
watch(open, now => {
  if (!now) return
  query.value = ''
  void sources.load()
})

const typed = computed(() => query.value.trim() !== '')
const results = computed(() => sources.resultsFor(query.value))

/** The groups shown, in order; before anything is typed, the games played last. */
interface Group {
  id: 'actions' | 'settings' | 'games'
  items: SearchItem[]
}
const groups = computed<Group[]>(() => {
  if (!typed.value)
    return sources.recentGames.value.length
      ? [{ id: 'games', items: sources.recentGames.value as SearchItem[] }]
      : []
  const r = results.value
  const all: Group[] = [
    { id: 'actions', items: r.actions as SearchItem[] },
    { id: 'settings', items: r.settings as SearchItem[] },
    { id: 'games', items: r.games as SearchItem[] },
  ]
  return all.filter(g => g.items.length > 0)
})
const nothing = computed(() => typed.value && groups.value.length === 0)
const suggestions = computed(() => results.value.suggestions)

/** Closes, then hands the choice to the host after the dialog has put the focus back, so a page
 * the host opens takes the focus after it. */
async function choose(item: SearchItem, start: boolean) {
  if (item.reason !== null) return
  const host = searchHost.value
  open.value = false
  await nextTick()
  if (!host) return
  switch (item.kind) {
    case 'action':
      return host.action(item.id)
    case 'setting':
      return host.setting(item.entry.key)
    case 'game':
      return host.game(item.game, start)
  }
}

/** Enter in the field: the first result that can be chosen (a suggestion when nothing matched). */
function chooseFirst(start: boolean) {
  const shown = nothing.value ? suggestions.value : groups.value.flatMap(g => g.items)
  const first = shown.find(i => i.reason === null)
  if (first) void choose(first, start)
}

const field = ref<{ $el: HTMLInputElement } | null>(null)
/** A letter typed while a result has the focus goes on in the field. */
function typeInField(e: KeyboardEvent) {
  const input = field.value?.$el
  if (!input || e.target === input || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.key.length !== 1 || e.key === ' ') return
  e.preventDefault()
  query.value += e.key
  void nextTick(() => input.focus())
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent :size="DialogSize.Palette" :aria-describedby="undefined" @keydown="typeInField">
      <DialogTitle class="sr-only">{{ t('search.title') }}</DialogTitle>
      <div
        class="flex h-legacy-control-lg flex-none items-center gap-legacy-8 border-b border-legacy-line px-legacy-12"
      >
        <DialogClose v-if="layout.touchDensity.value" as-child>
          <Button
            :variant="ButtonVariant.Ghost"
            :size="ButtonSize.IconRow"
            :icon="ArrowLeft"
            :label="t('search.close')"
          />
        </DialogClose>
        <Search
          v-else
          class="flex-none text-legacy-ink-muted"
          :size="20"
          :stroke-width="1.75"
          aria-hidden="true"
        />
        <Input
          ref="field"
          v-model="query"
          :variant="InputVariant.Palette"
          type="search"
          data-nav-initial
          :placeholder="t('search.field')"
          :aria-label="t('search.field')"
          @keydown.enter.exact.stop.prevent="chooseFirst(false)"
          @keydown.enter.ctrl.exact.stop.prevent="chooseFirst(true)"
        />
        <Kbd class="touch:hidden">{{ t('search.key.esc') }}</Kbd>
      </div>

      <div
        v-if="groups.length || nothing"
        class="min-h-legacy-0 flex-1 overflow-auto px-legacy-4 pt-legacy-4 pb-legacy-4"
      >
        <template v-for="g in groups" :key="g.id">
          <div
            class="px-legacy-8 pt-legacy-8 pb-legacy-2 text-legacy-overline text-legacy-ink-muted uppercase"
          >
            {{ t(`search.groups.${g.id}`) }}
          </div>
          <SearchResult
            v-for="item in g.items"
            :key="`${item.kind}:${item.kind === 'game' ? item.game.id : item.kind === 'setting' ? item.entry.key : item.id}`"
            :item="item"
            @choose="start => void choose(item, start)"
          />
        </template>

        <!-- X02 -->
        <div v-if="nothing" class="flex flex-col gap-legacy-8 px-legacy-8 py-legacy-8">
          <span class="text-legacy-heading">{{
            t('search.noResults', { query: query.trim() })
          }}</span>
          <template v-if="suggestions.length">
            <span class="text-legacy-ink-muted">{{ t('search.didYouMean') }}</span>
            <div class="flex flex-col">
              <SearchResult
                v-for="item in suggestions"
                :key="item.entry.key"
                :item="item"
                @choose="start => void choose(item, start)"
              />
            </div>
          </template>
        </div>
      </div>

      <footer
        class="flex flex-none flex-wrap items-center gap-legacy-12 border-t border-legacy-line px-legacy-12 py-legacy-6 text-legacy-caption text-legacy-ink-muted touch:hidden"
      >
        <span class="inline-flex items-center gap-legacy-6">
          <Kbd>{{ t('search.key.up') }}</Kbd>
          <Kbd>{{ t('search.key.down') }}</Kbd>
          {{ t('search.hint.choose') }}
        </span>
        <span class="inline-flex items-center gap-legacy-6">
          <Kbd>{{ t('search.key.enter') }}</Kbd>
          {{ t('search.hint.open') }}
        </span>
        <span class="inline-flex items-center gap-legacy-6">
          <Kbd>{{ t('search.key.esc') }}</Kbd>
          {{ t('search.hint.close') }}
        </span>
        <span class="ml-auto">{{ t('search.hint.controller') }}</span>
      </footer>
    </DialogContent>
  </Dialog>
</template>
