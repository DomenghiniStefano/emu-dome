import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import type { ConsoleId, LibraryGame, SettingEntry } from '@/emu'
import { i18n } from '@/i18n'
import { setErrorSink } from '@/lib/errors'
import type { GameFocus } from '@/lib/gameDetails'
import { library } from '@/lib/library'
import { useSettingsScope } from './useSettingsScope'

const bridge = vi.hoisted(() => ({ gameScope: vi.fn() }))
vi.mock('@/emu', () => ({ emu: { settings: { gameScope: bridge.gameScope } } }))
// The library as a plain reactive list the tests fill.
vi.mock('@/lib/library', async () => {
  const { reactive } = await import('vue')
  return { library: reactive({ games: [] as LibraryGame[] }) }
})

const EVERY: SettingEntry['consoles'] = ['gb', 'gbc', 'gba', 'nds', '3ds']
const entry = (key: string, levels: SettingEntry['levels'], consoles = EVERY) =>
  ({ key, levels, consoles }) as SettingEntry
const perConsole = entry('video.fps', ['default', 'global', 'console', 'game'])
const globalOnly = entry('general.theme', ['default', 'global'])
const twoScreens = entry('screens.custom', ['default', 'console', 'game'], ['nds', '3ds'])
let made = 0
const game = (console: ConsoleId, lastPlayed: number | null = null) =>
  ({ id: `${console}:${++made}`, title: `Game ${made}`, console, lastPlayed }) as LibraryGame
const focus: GameFocus = {
  scope: { level: 'game', console: 'nds', game: 'nds:01' },
  title: 'Kirby',
}

function setup(entries: SettingEntry[] = [perConsole], gameFocus: GameFocus | null = null) {
  const page = ref(entries)
  let scope!: ReturnType<typeof useSettingsScope>
  mount(
    defineComponent({
      setup() {
        scope = useSettingsScope(page, gameFocus)
        return () => h('div')
      },
    }),
    { global: { plugins: [i18n] } },
  )
  return { scope, page }
}

beforeEach(() => {
  vi.clearAllMocks()
  i18n.global.locale.value = 'en'
  library.games = [game('gb', 5), game('gba', 9), game('nds')]
  bridge.gameScope.mockResolvedValue(null)
})

describe('useSettingsScope', () => {
  it('opens at «Tutti i giochi», or at «Solo questo gioco» when it opened for a game', () => {
    expect(setup().scope.level.value).toBe('global')
    const forGame = setup([perConsole], focus).scope
    expect(forGame.level.value).toBe('game')
    expect(forGame.scope.value).toEqual(focus.scope)
  })

  it('starts on the console of the game it opened for, before the open game’s', async () => {
    bridge.gameScope.mockResolvedValue({ level: 'game', console: 'gb', game: 'gb:01' })
    const { scope } = setup([perConsole], focus)
    await scope.findContextConsole()
    expect(scope.contextConsole.value).toBe('nds')
  })

  it('says when the open game cannot be asked', async () => {
    const sink = vi.fn()
    setErrorSink(sink)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    bridge.gameScope.mockRejectedValue('boom')
    await setup().scope.findContextConsole()
    expect(sink).toHaveBeenCalledWith('boom')
    setErrorSink(null)
  })

  it('starts on the open game’s console, offered even without games of it in the library', async () => {
    bridge.gameScope.mockResolvedValue({ level: 'game', console: '3ds', game: '3ds:01' })
    const { scope } = setup()
    await scope.findContextConsole()
    expect(scope.contextConsole.value).toBe('3ds')
    expect(scope.consoleOptions.value.map(o => o.id)).toEqual(['gb', 'gba', 'nds', '3ds'])
  })

  it('without an open game, starts on the console played last, else the first one', async () => {
    const played = setup().scope
    await played.findContextConsole()
    expect(played.contextConsole.value).toBe('gba')

    library.games = [game('nds'), game('gb')]
    const never = setup().scope
    await never.findContextConsole()
    expect(never.contextConsole.value).toBe('gb')
  })

  it('a session scope or a failed question counts as no open game', async () => {
    bridge.gameScope.mockResolvedValueOnce({ level: 'session' })
    const session = setup().scope
    await session.findContextConsole()
    expect(session.contextConsole.value).toBe('gba')

    bridge.gameScope.mockRejectedValueOnce({ code: 'io' })
    const failed = setup().scope
    await failed.findContextConsole()
    expect(failed.contextConsole.value).toBe('gba')
  })

  it('with an empty library there is no console level at all', async () => {
    library.games = []
    const { scope } = setup()
    await scope.findContextConsole()
    expect(scope.contextConsole.value).toBeNull()
    expect(scope.levels.value).toEqual(['global'])
    expect(scope.scoped.value).toBe(true)
  })

  it('follows the library: a late answer picks a console, losing the chosen one moves off it', async () => {
    library.games = []
    const { scope } = setup()
    await scope.findContextConsole()
    library.games = [game('gb', 1), game('nds', 2)]
    await nextTick()
    expect(scope.contextConsole.value).toBe('nds')

    scope.pickConsole('gb')
    library.games = [game('gb', 1), game('nds', 2), game('gba')]
    await nextTick()
    expect(scope.contextConsole.value).toBe('gb')
    library.games = [game('gba'), game('nds')]
    await nextTick()
    expect(scope.contextConsole.value).toBe('gba')
  })

  it('picking a console in the menu selects its level; an unknown one changes nothing', async () => {
    const { scope } = setup()
    await scope.findContextConsole()
    scope.pickConsole('nds')
    expect(scope.level.value).toBe('console')
    expect(scope.scope.value).toEqual({ level: 'console', console: 'nds' })
    scope.pickConsole('3ds')
    expect(scope.contextConsole.value).toBe('nds')
    scope.level.value = 'global'
    scope.pickConsole('psx')
    expect(scope.level.value).toBe('global')
  })

  it('a page of settings for all games only has no scope bar, and edits «Tutti i giochi»', async () => {
    const { scope } = setup([globalOnly], focus)
    await scope.findContextConsole()
    expect(scope.scoped.value).toBe(false)
    expect(scope.levels.value).toEqual(['global'])
    expect(scope.effective.value).toBe('global')
    expect(scope.scope.value).toEqual({ level: 'global' })
  })

  it('moving to a page without the level chosen edits «Tutti i giochi», and back restores it', async () => {
    const { scope, page } = setup()
    await scope.findContextConsole()
    scope.pickConsole('gb')
    page.value = [globalOnly]
    expect(scope.effective.value).toBe('global')
    expect(scope.scope.value).toEqual({ level: 'global' })
    page.value = [perConsole]
    expect(scope.effective.value).toBe('console')
  })

  it('names the levels: the chosen console’s, the game’s, all games’', async () => {
    const { scope } = setup()
    const { t } = i18n.global
    await scope.findContextConsole()
    expect(scope.levelName('console')).toBe(
      t('settingsUi.scope.console', { console: t('console.gba') }),
    )
    expect(scope.levelName('game')).toBe(t('controls.levelGame'))
    expect(scope.levelName('global')).toBe(t('settingsUi.scope.global'))
  })

  it('a recent change opens at its console when offered, else at «Tutti i giochi»', async () => {
    const { scope } = setup()
    await scope.findContextConsole()
    scope.goTo('console', 'nds')
    expect(scope.scope.value).toEqual({ level: 'console', console: 'nds' })
    scope.goTo('console', '3ds')
    expect(scope.level.value).toBe('global')
    expect(scope.contextConsole.value).toBe('nds')
    scope.level.value = 'console'
    scope.goTo('game', null)
    expect(scope.level.value).toBe('global')
  })

  it('a page about DS / 3DS offers only their consoles, and keeps the console chosen elsewhere (#176)', async () => {
    library.games = [game('gb', 5), game('gba', 9), game('nds'), game('3ds', 7)]
    const { scope, page } = setup()
    await scope.findContextConsole()
    scope.pickConsole('gba')
    page.value = [twoScreens]
    expect(scope.consoleOptions.value.map(o => o.id)).toEqual(['nds', '3ds'])
    // The page's console played last stands in for the GBA chosen on another page.
    expect(scope.contextConsole.value).toBe('3ds')
    expect(scope.scope.value).toEqual({ level: 'console', console: '3ds' })
    scope.pickConsole('gb')
    expect(scope.contextConsole.value).toBe('3ds')
    page.value = [perConsole]
    expect(scope.contextConsole.value).toBe('gba')
  })

  it('a page about DS / 3DS with none of their games has no console level', async () => {
    library.games = [game('gba', 9)]
    const { scope } = setup([twoScreens])
    await scope.findContextConsole()
    expect(scope.consoleOptions.value).toEqual([])
    expect(scope.levels.value).toEqual(['global'])
  })

  it('«Un gioco» without a game from its details: offered with the page’s games, edits all games until one is picked', async () => {
    library.games = [game('gba', 9), game('nds'), game('gb')]
    const { scope, page } = setup()
    await scope.findContextConsole()
    expect(scope.levels.value).toContain('game')
    expect(scope.pickable.value.map(g => g.console).sort()).toEqual(['gb', 'gba', 'nds'])
    // The picker opening: the voice shows chosen, the rows still edit «Tutti i giochi».
    scope.level.value = 'game'
    expect(scope.shown.value).toBe('game')
    expect(scope.effective.value).toBe('global')
    expect(scope.scope.value).toEqual({ level: 'global' })
    const nds = library.games[1]!
    scope.pickGame(nds)
    expect(scope.effective.value).toBe('game')
    expect(scope.scope.value).toEqual({ level: 'game', console: 'nds', game: nds.id })
    expect(scope.contextConsole.value).toBe('nds')
    expect(scope.game.value?.title).toBe(nds.title)
    // A page about DS / 3DS picks among their games only.
    page.value = [twoScreens]
    expect(scope.pickable.value.map(g => g.console)).toEqual(['nds'])
  })

  it('no games of the page’s consoles and none chosen: no «Un gioco»', async () => {
    library.games = [game('gba', 9)]
    const { scope } = setup([twoScreens])
    await scope.findContextConsole()
    expect(scope.levels.value).not.toContain('game')
  })
})
