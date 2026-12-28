<script setup lang="ts">
// The Library in TV mode (#30, r02 L01 `-t`): the same library and actions as the desk's, laid out
// for the sofa. At the top the game played last (DetailsHero `compact`, the cover 200): «Riprendi»
// (or «Gioca»), where the focus starts, and «Dettagli del gioco»; then «Continua a giocare» with the
// other games played last (no buttons in TV: A on a card opens its details), then the shelves
// «Preferiti» and one per console (tvShelves.ts), each a block of CoverTiles in seven columns.
//
// Controller (Kit «Riprendere un gioco in TV»): A on a cover opens its details, X resumes or plays
// it, Start opens its Menu «…» (GameTileMenu); the d-pad moves by nav.ts's spatial rule. Back from a
// game's details, that game's cover takes the focus (useLibraryFocus). The keys' bar follows the
// focus (tvLibraryAt.ts): «A Riprendi · Y Cerca» on the head, A / X / Y on a cover. Each shelf renders a page of
// covers and the next as the focus nears its end (tvShelves.ts), so a library of thousands draws
// only what is near. The focus tints the haze (`ambientGame`, as on the desk).
import { computed, onBeforeUnmount, onMounted, reactive, ref, useTemplateRef } from 'vue'
import { Info, Play } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { ContinueCard, ContinueCards } from '@/design-system/components/continue-card'
import { CoverTile, CoverTiles } from '@/design-system/components/cover-tile'
import { DetailsHero } from '@/design-system/components/details-hero'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { SectionPage } from '@/design-system/components/section-page'
import { emu, type GameId, type LibraryGame } from '@/emu'
import { useErrorSink } from '@/composables/useToasts'
import { gamePlayedLabel, lastPlayedLabel, playTimeLabel, whenMidLabel } from '@/i18n/labels'
import { ambientGame } from '@/lib/ambient'
import { versionCount } from '@/lib/families'
import { library, libraryFamilies } from '@/lib/library'
import { ignore } from '@/lib/errors'
import { coverOf } from '@/components/cover/coverOf'
import GameTileMenu from '@/components/library/GameTileMenu.vue'
import type { StartAt } from '@/components/game/useGameLaunch'
import { missingOf, resumeSource, resumes } from '@/components/library/libraryView'
import { TILE_OF } from '@/components/library/useCoverWindow'
import { useLibraryFocus } from '@/components/library/useLibraryFocus'
import { useResumePoints } from '@/components/library/useResumePoints'
import { tvLibraryAt } from './tvLibraryAt'
import { firstShelfLimit, shelfLimitAfter, shelfTitle, tvShelves, type ShelfId } from './tvShelves'

const props = defineProps<{
  games: LibraryGame[]
  /** Back from this game's details: its cover takes the first focus (read on mount). */
  returnTo: GameId | null
  /** The id of the game whose Menu «…» is open. */
  menuFor: string | null
}>()
const emit = defineEmits<{
  /** `at`: `newest` for «Riprendi», its newest save found once the game opened. */
  open: [game: LibraryGame, at?: StartAt]
  details: [LibraryGame]
  menu: [LibraryGame, boolean]
  flags: [LibraryGame, { favourite?: boolean; hidden?: boolean }]
  rename: [LibraryGame]
  separated: [LibraryGame, boolean]
}>()

const { t } = useI18n()
const failWith = useErrorSink()

const page = useTemplateRef<{ $el: HTMLElement }>('page')
const root = computed(() => page.value?.$el ?? null)
useLibraryFocus(root, props.returnTo)

// One tile per family of regional versions (#102), its shown version.
const shelves = computed(() => tvShelves(props.games, libraryFamilies.value.tucked))
const played = computed(() => shelves.value.find(s => s.id === 'continue')?.games ?? [])
const resume = useResumePoints(played, failWith)
const covers = computed(() => shelves.value.filter(s => s.id !== 'continue'))

/** The head: the game played last, else the first of the shelves. */
const hero = computed(() => played.value[0] ?? covers.value[0]?.games[0] ?? null)
const heroMeta = computed(() => {
  const g = hero.value
  if (!g) return ''
  return g.lastPlayed === null
    ? t('library.neverPlayed')
    : t('tv.hero.meta', {
        time: playTimeLabel(g.playTimeSecs, true),
        when: whenMidLabel(g.lastPlayed),
      })
})
/** «Riprendi» for a game played before (the desk Library's rule, `resumes`), from its newest save
 * found once the game opened (after the Drive pull), else the game from its start screen. */
const play = (g: LibraryGame) => emit('open', g, resumes(g) ? 'newest' : undefined)

const cards = computed(() =>
  played.value.slice(1).map(g => {
    const from = resumeSource(resume.value[g.id])
    // TV's card gives the line one row: the in-game save in one word there.
    const key =
      from?.key === 'library.continue.fromInGame' ? 'library.continue.fromInGameTv' : from?.key
    return {
      game: g,
      meta: t('library.continue.meta', {
        console: t(`consoleShort.${g.console}`),
        time: playTimeLabel(g.playTimeSecs),
        when: lastPlayedLabel(g.lastPlayed ?? 0),
      }),
      from: from && key ? t(key, from.params ?? {}) : undefined,
      shot: resume.value[g.id]?.thumbUrl ?? undefined,
      missing: missingOf(g, library.folders),
    }
  }),
)
/** A card: A opens the game's details (a02-007; the keys' bar says «Dettagli del gioco»). */
function onCardFocused(c: (typeof cards.value)[number]) {
  ambientGame.value = c.game
  tvLibraryAt.value = 'details'
}

// ---- The covers each shelf renders (tvShelves.ts: a page, the next as the focus nears its end)

const limits = reactive<Partial<Record<ShelfId, number>>>({})
const limitOf = (id: ShelfId) => {
  const shelf = shelves.value.find(s => s.id === id)
  return limits[id] ?? (shelf ? firstShelfLimit(shelf, props.returnTo) : 0)
}
// A game can sit on two shelves («Preferiti» and its console's): its Menu opens on the shelf whose
// cover has the focus, never on both.
const menuShelf = ref<ShelfId | null>(null)
function openMenu(shelf: ShelfId, g: LibraryGame, open: boolean) {
  if (open) menuShelf.value = shelf
  emit('menu', g, open)
}

function onFocused(id: ShelfId, g: LibraryGame, index: number) {
  menuShelf.value = id
  ambientGame.value = g
  tvLibraryAt.value = 'cover'
  const total = shelves.value.find(s => s.id === id)?.games.length ?? 0
  limits[id] = shelfLimitAfter(limitOf(id), index, total)
}

// ---- Start: the focused cover's Menu (Start is no nav step: the menu event, outside a game)

function focusedGame(): LibraryGame | undefined {
  const tile = document.activeElement?.closest<HTMLElement>(`[${TILE_OF}]`)
  const id = tile && root.value?.contains(tile) ? tile.getAttribute(TILE_OF) : null
  return id ? props.games.find(g => g.id === id) : undefined
}
let unlisten: (() => void) | null = null
let gone = false
async function listenStart() {
  const off = await emu.onMenu(() => {
    const g = focusedGame()
    if (g) emit('menu', g, true)
  })
  if (gone) off()
  else unlisten = off
}
onMounted(() =>
  ignore(listenStart(), 'Start opens no Menu in the TV library: the covers keep A and X'),
)
onBeforeUnmount(() => {
  gone = true
  unlisten?.()
  tvLibraryAt.value = 'cover'
})
</script>

<template>
  <!-- The package's TV page starts 40 under the sections (`.ed-shell__main > .ed-page`); the
       page's `in-shell-main:` does not reach it through the shell's own boxes. -->
  <SectionPage ref="page" :title="t('shell.library')" tab-title class="tv:pt-(--d-shell-top)">
    <DetailsHero
      v-if="hero"
      v-bind="coverOf(hero)"
      :console-name="t(`console.${hero.console}`)"
      :console="t(`consoleShort.${hero.console}`)"
      :meta="heroMeta"
      :missing="!hero.available"
      compact
    >
      <template #actions>
        <Button
          :emphasis="ButtonEmphasis.High"
          :size="ButtonSize.Large"
          :icon="Play"
          :disabled="!hero.available"
          data-nav-initial
          @focus="tvLibraryAt = resumes(hero) ? 'resume' : 'play'"
          @click="play(hero)"
          >{{ t(resumes(hero) ? 'library.hero.resume' : 'library.hero.play') }}</Button
        >
        <Button
          :size="ButtonSize.Large"
          :icon="Info"
          @focus="tvLibraryAt = 'details'"
          @click="emit('details', hero)"
          >{{ t('library.hero.details') }}</Button
        >
      </template>
    </DetailsHero>
    <LabelledBlock v-if="cards.length" :title="t('library.continue.title')">
      <ContinueCards>
        <ContinueCard
          v-for="c in cards"
          :key="c.game.id"
          :title="c.game.title"
          :color="c.game.colour"
          :shot="c.shot"
          :shot-top="c.game.console === 'nds' || c.game.console === '3ds'"
          :meta="c.meta"
          :from="c.from"
          :missing="c.missing"
          @open="emit('details', c.game)"
          @play="play(c.game)"
          @focusin="onCardFocused(c)"
        />
      </ContinueCards>
    </LabelledBlock>
    <LabelledBlock v-for="s in covers" :key="s.id" :title="t(shelfTitle(s.id))">
      <CoverTiles>
        <CoverTile
          v-for="(g, i) in s.games.slice(0, limitOf(s.id))"
          :key="g.id"
          v-bind="{ [TILE_OF]: g.id, ...coverOf(g) }"
          :console="t(`consoleShort.${g.console}`)"
          :meta="gamePlayedLabel(g)"
          :versions="versionCount(libraryFamilies, g.id)"
          :resume="resumes(g)"
          :missing="missingOf(g, library.folders)"
          :menu="menuFor === g.id && menuShelf === s.id"
          @update:menu="(open: boolean) => openMenu(s.id, g, open)"
          @open="emit('details', g)"
          @play="play(g)"
          @focusin="onFocused(s.id, g, i)"
        >
          <template #menu>
            <GameTileMenu
              :game="g"
              @flags="f => emit('flags', g, f)"
              @rename="emit('rename', g)"
              @separated="sep => emit('separated', g, sep)"
            />
          </template>
        </CoverTile>
      </CoverTiles>
    </LabelledBlock>
  </SectionPage>
</template>
