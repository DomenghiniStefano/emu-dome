// The level the Settings section edits (the scope bar): «Tutti i giochi», «Giochi <console> ▾»
// (the consoles with games in the library, starting on the open game's console, else the last
// one played: design, #41) and «Un gioco»: the game the section opened for from its details (L06),
// chosen on arrival, or one picked in the bar's own picker (package SCHERMATE «T01», a11-205…208),
// among the library's games of the consoles the page is about.
import { computed, ref, type Ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import {
  emu,
  type ConsoleId,
  type LibraryGame,
  type SettingEntry,
  type SettingLevel,
  type SettingsScope,
} from '@/emu'
import { reportError } from '@/lib/errors'
import { gameScopeOf, type GameFocus } from '@/lib/gameDetails'
import { library } from '@/lib/library'
import { pageLevels } from '@/lib/settingsModel'
import {
  effectiveLevel,
  offersGameLevel,
  pageConsole,
  pageConsoles,
  scopeAt,
  scopeConsoles,
  scopeLevels,
  type EditLevel,
} from './settingsPage'

export function useSettingsScope(pageEntries: Ref<SettingEntry[]>, gameFocus: GameFocus | null) {
  const { t } = useI18n()

  const level = ref<EditLevel>(gameFocus ? 'game' : 'global')
  /** The console chosen (the game's, the open game's, or picked in the menu); null: none yet. */
  const chosenConsole = ref<ConsoleId | null>(null)
  /** The open game's console, when a game is open. */
  const openConsole = ref<ConsoleId | null>(null)
  /** «Un gioco»'s game: the one the section opened for, else the one picked in the bar. */
  const game = ref<GameFocus | null>(gameFocus)

  /** The consoles of this page's menu: with games, and among those its rows are for (#176). */
  const consoles = computed(() =>
    scopeConsoles(
      library.games,
      [openConsole.value, gameFocus?.scope.console, game.value?.scope.console],
      pageConsoles(pageEntries.value),
    ),
  )
  const consoleOptions = computed(() =>
    consoles.value.map(c => ({
      id: c,
      text: t('settingsUi.scope.console', { console: t(`console.${c}`) }),
    })),
  )
  /** The console the scope bar shows here. It follows the library too: a late answer picks
   * one, losing the chosen console's last game moves off it. */
  const contextConsole = computed(() =>
    pageConsole(chosenConsole.value, consoles.value, library.games),
  )

  async function findContextConsole() {
    const open = await emu.settings.gameScope().catch((e: unknown) => {
      reportError(e)
      return null
    })
    openConsole.value = open && open.level === 'game' ? open.console : null
    chosenConsole.value = gameFocus?.scope.console ?? openConsole.value ?? null
  }

  /** A console picked in the scope menu: it also selects the console level. */
  function pickConsole(id: string) {
    const c = consoles.value.find(x => x === id)
    if (!c) return
    chosenConsole.value = c
    level.value = 'console'
  }

  /** The games «Un gioco» picks from: not hidden, of the consoles the page is about, by title. */
  const pickable = computed(() => {
    const offered = pageConsoles(pageEntries.value)
    return library.games
      .filter(g => !g.hidden && offered.includes(g.console))
      .sort((a, b) => a.title.localeCompare(b.title))
  })
  /** «Un gioco» is offered: a game chosen already, or games to pick from. */
  const forGame = computed(() => game.value !== null || pickable.value.length > 0)
  /** The page has settings per console or per game: the scope bar is shown. */
  const scoped = computed(
    () =>
      pageLevels(pageEntries.value).has('console') ||
      offersGameLevel(pageEntries.value, forGame.value),
  )
  const levels = computed(() => scopeLevels(pageEntries.value, contextConsole.value, forGame.value))
  /** The voice the bar shows chosen: the level chosen, when this page has it («Un gioco» too while
   * its picker opens with no game yet). */
  const shown = computed(() => effectiveLevel(levels.value, level.value))
  /** The level in effect: the one shown, «Tutti i giochi» while «Un gioco» has no game. */
  const effective = computed<EditLevel>(() =>
    shown.value === 'game' && game.value === null ? 'global' : shown.value,
  )
  const scope = computed<SettingsScope>(() =>
    scopeAt(effective.value, contextConsole.value, game.value?.scope ?? null),
  )

  /** A game picked in the bar: its voice, and its console the console's (ScopeBar's header). */
  function pickGame(g: LibraryGame) {
    game.value = { scope: gameScopeOf(g), title: g.title }
    chosenConsole.value = g.console
    level.value = 'game'
  }

  /** The words of the scope bar for a level. */
  function levelName(l: SettingLevel): string {
    if (l === 'console' && contextConsole.value)
      return t('settingsUi.scope.console', { console: t(`console.${contextConsole.value}`) })
    if (l === 'game') return t('controls.levelGame')
    return t('settingsUi.scope.global')
  }

  /** A recent change opens at the level it was made, when its console is offered. */
  function goTo(l: SettingLevel, console: ConsoleId | null) {
    if (l === 'console' && console && consoles.value.includes(console)) {
      chosenConsole.value = console
      level.value = 'console'
    } else level.value = 'global'
  }

  return {
    level,
    contextConsole,
    consoleOptions,
    findContextConsole,
    pickConsole,
    game,
    pickable,
    pickGame,
    scoped,
    levels,
    shown,
    effective,
    scope,
    levelName,
    goTo,
  }
}
