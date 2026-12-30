import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref, watch } from 'vue'
import type { GameInfo, LibraryGame } from '@/emu'
import { i18n } from '@/i18n'
import { causeText, errorText } from '@/i18n/labels'
import { flow, ResumeAnswer, sceneDived } from './gameFlow'
import { launchFailure, startProblem } from './launch'
import { useGameLaunch } from './useGameLaunch'
import type { GameSession } from './useGameSession'
import type { Toasts } from '@/composables/useToasts'

const bridge = vi.hoisted(() => ({
  openGame: vi.fn(),
  libraryOpen: vi.fn(),
  startupGame: vi.fn(),
  startupLastGame: vi.fn(),
  onOpenGame: vi.fn(),
  setPaused: vi.fn(),
  setMenuOpen: vi.fn(),
  loadState: vi.fn(),
  abandonGame: vi.fn(),
  restoreLatest: vi.fn(),
  openSavesFolder: vi.fn(),
  pick: vi.fn(),
  title: vi.fn(),
  clearToLaunch: vi.fn(),
  readSetting: vi.fn(),
}))
// `general.bgpause`, read when a game is ready while EmuDome is not in front.
vi.mock('@/lib/settingsModel', () => ({ readSetting: bridge.readSetting }))
// G05 (#31): the cloud's question before a library game opens.
vi.mock('@/components/cloud/cloudState', () => ({ clearToLaunch: bridge.clearToLaunch }))
vi.mock('@/emu', () => ({
  AUTO_SLOT: 0,
  isAutoSlot: (s: number) => [0, 102, 103, 104, 105].includes(s),
  emu: {
    openGame: bridge.openGame,
    library: { open: bridge.libraryOpen },
    startupGame: bridge.startupGame,
    startupLastGame: bridge.startupLastGame,
    onOpenGame: bridge.onOpenGame,
    pickGameFile: bridge.pick,
    gameFileTitle: bridge.title,
    setPaused: bridge.setPaused,
    setMenuOpen: bridge.setMenuOpen,
    loadState: bridge.loadState,
    abandonGame: bridge.abandonGame,
    saves: { restoreLatest: bridge.restoreLatest, openFolder: bridge.openSavesFolder },
  },
}))

const info = (title: string) => ({ title }) as GameInfo
const minish = {
  id: 'gba:01',
  title: 'The Minish Cap',
  path: 'C:/roms/minish.gba',
  colour: '#2a6',
} as LibraryGame
const unreadable = {
  code: 'saveUnreadable',
  params: { game: 'gba:01', aside: 'broken-1.sav', backupAt: 1700 },
}
// A file opened by its path: Rust identified it and names its key in the error.
const kirbyUnreadable = {
  code: 'saveUnreadable',
  params: { game: 'gba:0c', aside: 'broken-2.sav', backupAt: 1800 },
}

/** G02 for a failure that names no file. */
const noFile = { file: null, path: null }

function setup() {
  const session = {
    prepare: vi.fn(),
    begin: vi.fn(async () => {}),
    resumeFromSave: vi.fn((slot: number) => bridge.loadState(slot)),
    close: vi.fn(async () => {}),
    requestClose: vi.fn(async () => true),
    end: vi.fn(),
    game: ref<GameInfo | null>(null),
  }
  const toasts = { notify: vi.fn(), fail: vi.fn(), failWith: vi.fn() }
  let launch!: ReturnType<typeof useGameLaunch>
  mount(
    defineComponent({
      setup() {
        launch = useGameLaunch(session as unknown as GameSession, toasts as unknown as Toasts)
        // GameOpen's part: the scene dives as soon as the game is ready.
        watch(
          () => flow.launching?.ready,
          ready => {
            if (ready) sceneDived()
          },
        )
        return () => h('div')
      },
    }),
    { global: { plugins: [i18n] } },
  )
  return { launch, session, toasts }
}

beforeEach(() => {
  vi.clearAllMocks()
  i18n.global.locale.value = 'en'
  Object.assign(flow, {
    launching: null,
    startError: null,
    saveBroken: null,
    resumeAsk: false,
    crashed: null,
    ending: false,
  })
  bridge.openGame.mockResolvedValue(info('MINISH'))
  bridge.libraryOpen.mockResolvedValue(info('MINISH'))
  // Rust's title of a file outside the library: its name without folder and extension.
  bridge.title.mockImplementation(async (path: string) =>
    (path.split('/').pop() ?? path).replace(/\.[^.]+$/, ''),
  )
  bridge.clearToLaunch.mockResolvedValue(true)
  bridge.readSetting.mockResolvedValue({ key: 'general.bgpause', value: true })
  // EmuDome in front, unless a test says otherwise.
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  for (const f of [
    bridge.setPaused,
    bridge.setMenuOpen,
    bridge.loadState,
    bridge.abandonGame,
    bridge.restoreLatest,
    bridge.openSavesFolder,
  ])
    f.mockResolvedValue(undefined)
})

describe('launch', () => {
  it('tells an unreadable in-game save (E04) from any other failure (G02)', () => {
    expect(launchFailure(unreadable)).toEqual({
      kind: 'saveBroken',
      game: 'gba:01',
      backupAt: 1700,
    })
    expect(launchFailure({ code: 'io' })).toEqual({
      kind: 'startError',
      problem: { reason: errorText({ code: 'io' }), ...noFile },
    })
    expect(launchFailure(new Error('boom'))).toEqual({
      kind: 'startError',
      problem: { reason: errorText(new Error('boom')), ...noFile },
    })
  })

  it('shows the file and its place as Rust sends them, never parsed from the text (#128)', () => {
    const uri = 'content://com.android.providers.downloads.documents/document/msf%3A1000'
    const rom = {
      code: 'romUnreadable',
      params: { file: 'Kirby (USA).gba', path: uri, cause: 'permissionDenied' },
    } as const
    expect(startProblem(rom)).toEqual({
      reason: causeText('romUnreadable', 'permissionDenied'),
      file: 'Kirby (USA).gba',
      path: uri,
    })
    const cloud = { code: 'documentNotLocal', params: { file: 'Kirby.gba' } } as const
    expect(startProblem(cloud)).toEqual({ reason: errorText(cloud), file: 'Kirby.gba', path: null })
    const folder = {
      code: 'saveFolderUnavailable',
      params: { folder: 'D:/EmuDome/saves/gba/1a', cause: 'notFound' },
    } as const
    expect(startProblem(folder)).toEqual({
      reason: errorText(folder),
      file: null,
      path: 'D:/EmuDome/saves/gba/1a',
    })
  })
})

describe('useGameLaunch', () => {
  it('opens the file given under its file name, G01 showing only while it loads', async () => {
    const { launch, session } = setup()
    let shownWhileLoading: unknown = null
    bridge.openGame.mockImplementationOnce(async () => {
      shownWhileLoading = { ...flow.launching }
      return info('MINISH')
    })
    await launch.openFile('C:/roms/Minish Cap.gba')
    expect(bridge.pick).not.toHaveBeenCalled()
    expect(shownWhileLoading).toEqual({ title: 'Minish Cap', colour: null, game: null })
    expect(flow.launching).toBeNull()
    // A file: no choice of where to start (the resume question may be asked).
    expect(session.begin).toHaveBeenCalledWith(info('MINISH'), null, 'none')
  })

  it('opens another library game only once the open one has closed (#32, the quick menu search)', async () => {
    const { launch, session } = setup()
    const order: string[] = []
    session.requestClose.mockImplementationOnce(async () => {
      order.push('close')
      return true
    })
    bridge.libraryOpen.mockImplementationOnce(async () => {
      order.push('open')
      return info('MINISH')
    })
    await launch.switchToLibraryGame(minish)
    expect(order).toEqual(['close', 'open'])
    expect(bridge.libraryOpen).toHaveBeenCalledWith('gba:01', undefined)
    // Opened from the search while another runs: no choice of where to start.
    expect(session.begin).toHaveBeenCalledWith(info('MINISH'), minish, 'none')
  })

  it('opens nothing when the open game stays («Chiudere senza salvare?» answered «Annulla»)', async () => {
    const { launch, session } = setup()
    session.requestClose.mockResolvedValueOnce(false)
    await launch.switchToLibraryGame(minish)
    expect(bridge.libraryOpen).not.toHaveBeenCalled()
    expect(session.begin).not.toHaveBeenCalled()
  })

  it('asks for a file when none is given; a cancelled picker opens nothing', async () => {
    const { launch, session } = setup()
    bridge.pick.mockResolvedValueOnce(null)
    await launch.openFile()
    expect(bridge.pick).toHaveBeenCalledOnce()
    expect(bridge.openGame).not.toHaveBeenCalled()
    expect(session.begin).not.toHaveBeenCalled()

    bridge.pick.mockResolvedValueOnce('C:/roms/kirby.gba')
    await launch.openFile()
    expect(bridge.openGame).toHaveBeenCalledWith('C:/roms/kirby.gba')
  })

  it('lets Rust pick (it checks the extensions), naming them in the dialog', async () => {
    const { launch } = setup()
    bridge.pick.mockResolvedValueOnce(null)
    await launch.openFile()
    expect(bridge.pick).toHaveBeenCalledWith(i18n.global.t('library.dialogFilter'))
  })

  it('tells the user when the picker fails or refuses the file, and opens nothing', async () => {
    const { launch, toasts } = setup()
    bridge.pick.mockRejectedValueOnce({ code: 'unsupportedFormat', params: { ext: 'zip' } })
    await launch.openFile()
    expect(bridge.openGame).not.toHaveBeenCalled()
    expect(toasts.failWith).toHaveBeenCalledOnce()
  })

  it('titles a document by the name Rust reads, never by its URI (Android)', async () => {
    const { launch } = setup()
    const uri = 'content://downloads/document/raw%3A%2Fstorage%2FDownload%2FKirby.gba'
    bridge.title.mockResolvedValueOnce('Kirby')
    bridge.openGame.mockRejectedValueOnce({ code: 'io' })
    await launch.openFile(uri)
    expect(bridge.title).toHaveBeenCalledWith(uri)
    expect(flow.startError).toEqual({
      title: 'Kirby',
      reason: errorText({ code: 'io' }),
      ...noFile,
    })

    // A name the provider does not tell: a generic title, still not the URI.
    bridge.title.mockResolvedValueOnce(null)
    bridge.openGame.mockRejectedValueOnce({ code: 'io' })
    await launch.openFile(uri)
    expect(flow.startError?.title).toBe(i18n.global.t('flow.untitledGame'))
  })

  it('opens the game given at startup, and nothing without one', async () => {
    const { launch } = setup()
    bridge.startupGame.mockResolvedValueOnce(null)
    await launch.openStartupGame()
    expect(bridge.openGame).not.toHaveBeenCalled()
    bridge.startupGame.mockResolvedValueOnce('C:/roms/kirby.gba')
    await launch.openStartupGame()
    expect(bridge.openGame).toHaveBeenCalledWith('C:/roms/kirby.gba')
    expect(bridge.pick).not.toHaveBeenCalled()
  })

  it('a game that reaches the running app opens like the startup game (Android «Open with»)', async () => {
    const { launch, session } = setup()
    const uri = 'content://downloads/document/42'
    bridge.title.mockResolvedValueOnce('Kirby')
    await launch.openArrivedGame(uri)
    // No game open: no question, the document opens, titled by its name and never its URI.
    expect(session.requestClose).not.toHaveBeenCalled()
    expect(bridge.openGame).toHaveBeenCalledWith(uri)
    expect(bridge.title).toHaveBeenCalledWith(uri)
    expect(session.begin).toHaveBeenCalledWith(info('MINISH'), null, 'none')
  })

  it('an arriving game closes the open one first, and opens nothing if it stays open', async () => {
    const { launch, session } = setup()
    session.game.value = info('OPEN')
    const order: string[] = []
    session.requestClose.mockImplementationOnce(async () => {
      order.push('close')
      return true
    })
    bridge.openGame.mockImplementationOnce(async () => {
      order.push('open')
      return info('MINISH')
    })
    await launch.openArrivedGame('content://downloads/document/1')
    expect(order).toEqual(['close', 'open'])

    // «Annulla» on «Chiudere senza salvare?»: the request is dropped.
    bridge.openGame.mockClear()
    session.requestClose.mockResolvedValueOnce(false)
    await launch.openArrivedGame('content://downloads/document/2')
    expect(bridge.openGame).not.toHaveBeenCalled()
  })

  it('of two games arriving while the close question is up, only the newer opens (rule 7)', async () => {
    const { launch, session } = setup()
    session.game.value = info('OPEN')
    let answer!: (closed: boolean) => void
    session.requestClose.mockImplementationOnce(() => new Promise<boolean>(r => (answer = r)))
    const first = launch.openArrivedGame('content://downloads/document/1')
    const second = launch.openArrivedGame('content://downloads/document/2')
    await second
    // The question is asked once, for the newest.
    expect(session.requestClose).toHaveBeenCalledOnce()
    answer(true)
    await first
    expect(bridge.openGame).toHaveBeenCalledOnce()
    expect(bridge.openGame).toHaveBeenCalledWith('content://downloads/document/2')
  })

  it('a game arriving while another is loading opens after it, never dropped', async () => {
    const { launch, session } = setup()
    let loaded!: (g: GameInfo) => void
    bridge.openGame.mockImplementationOnce(() => new Promise<GameInfo>(r => (loaded = r)))
    session.begin.mockImplementationOnce(async () => {
      session.game.value = info('FIRST')
    })
    const first = launch.openFile('C:/roms/first.gba')
    await vi.waitFor(() => expect(bridge.openGame).toHaveBeenCalled())
    const arrived = launch.openArrivedGame('content://downloads/document/7')
    expect(session.requestClose).not.toHaveBeenCalled()
    loaded(info('FIRST'))
    await Promise.all([first, arrived])
    // The first one runs by now: its close question comes, then the arrived one opens.
    expect(session.requestClose).toHaveBeenCalledOnce()
    expect(bridge.openGame).toHaveBeenLastCalledWith('content://downloads/document/7')
  })

  it('listens to emu://open-game and opens what arrives', async () => {
    const { launch } = setup()
    let deliver!: (game: string) => void
    bridge.onOpenGame.mockImplementationOnce(async (cb: (game: string) => void) => {
      deliver = cb
      return () => {}
    })
    await launch.listenArrivedGames()
    deliver('content://downloads/document/3')
    await vi.waitFor(() =>
      expect(bridge.openGame).toHaveBeenCalledWith('content://downloads/document/3'),
    )
  })

  it('opens the last game when Rust names one and no game was given', async () => {
    const { launch, session } = setup()
    bridge.startupGame.mockResolvedValueOnce(null)
    bridge.startupLastGame.mockResolvedValueOnce(minish)
    await launch.openStartupGame()
    expect(bridge.libraryOpen).toHaveBeenCalledWith(minish.id, undefined)
    // «All'avvio EmuDome apre: L'ultimo gioco»: no choice of where to start.
    expect(session.begin).toHaveBeenCalledWith(info('MINISH'), minish, 'none')
    // A game given at startup wins: the last game is not even asked for.
    bridge.startupLastGame.mockClear()
    bridge.startupGame.mockResolvedValueOnce('C:/roms/kirby.gba')
    await launch.openStartupGame()
    expect(bridge.startupLastGame).not.toHaveBeenCalled()
  })

  it('opens a library game by its id, over its cover colour, and counts it as that game', async () => {
    const { launch, session } = setup()
    await launch.openLibraryGame(minish)
    expect(bridge.libraryOpen).toHaveBeenCalledWith(minish.id, undefined)
    // «Gioca»: the user chose, never asked where to resume.
    expect(session.begin).toHaveBeenCalledWith(info('MINISH'), minish, 'play')
    expect(bridge.loadState).not.toHaveBeenCalled()
  })

  it('«Riprendi» / «Apri il gioco e carica»: the session starts from the slot itself (#257)', async () => {
    const { launch, session } = setup()
    await launch.openLibraryGame(minish, 3)
    // Rust loads it as the start's one load (`stateLoaded` resumed): the shell loads nothing
    // after the start and asks nothing (Rust answers `resumable` false).
    expect(bridge.libraryOpen).toHaveBeenCalledWith(minish.id, 3)
    expect(session.begin).toHaveBeenCalledWith(info('MINISH'), minish, 3)
    expect(bridge.loadState).not.toHaveBeenCalled()
    expect(session.resumeFromSave).not.toHaveBeenCalled()
    // Only held still behind the opening scene's dive; the session lets it go.
    expect(bridge.setPaused).toHaveBeenCalledExactlyOnceWith(true)
  })

  it('the library’s «Riprendi»: no slot chosen before the open, the newest after the pull', async () => {
    const { launch, session } = setup()
    await launch.openLibraryGame(minish, 'newest')
    // The slot is Rust's `newestSave`, read once the game opened (after the Drive pull): the
    // interface names none.
    expect(bridge.libraryOpen).toHaveBeenCalledWith(minish.id, undefined)
    expect(session.begin).toHaveBeenCalledWith(info('MINISH'), minish, 'newest')
  })

  it('a game that cannot start shows G02 with the reason, and loads no quick save', async () => {
    const { launch, session } = setup()
    bridge.libraryOpen.mockRejectedValueOnce({ code: 'io' })
    await launch.openLibraryGame(minish, 3)
    expect(flow.startError).toEqual({
      title: minish.title,
      reason: errorText({ code: 'io' }),
      ...noFile,
    })
    expect(flow.launching).toBeNull()
    expect(session.begin).not.toHaveBeenCalled()
    expect(bridge.loadState).not.toHaveBeenCalled()
  })

  it('a failure after the game opened is told over it, not as G02 «could not start»', async () => {
    const { launch, session, toasts } = setup()
    session.begin.mockRejectedValueOnce({ code: 'stateInvalid', params: { slot: 0 } })
    await launch.openLibraryGame(minish)
    expect(flow.startError).toBeNull()
    expect(flow.launching).toBeNull()
    expect(toasts.failWith).toHaveBeenCalledWith({ code: 'stateInvalid', params: { slot: 0 } })
  })

  it('G05: a game open on another device opens only on «Gioca comunque»', async () => {
    const { launch, session } = setup()
    bridge.clearToLaunch.mockResolvedValueOnce(false)
    await launch.openLibraryGame(minish, 3)
    expect(bridge.clearToLaunch).toHaveBeenCalledWith(minish)
    expect(bridge.libraryOpen).not.toHaveBeenCalled()
    expect(session.begin).not.toHaveBeenCalled()
    expect(flow.launching).toBeNull()
    // The answer let go of the launch: the next one goes through.
    await launch.openLibraryGame(minish)
    expect(bridge.libraryOpen).toHaveBeenCalledWith(minish.id, undefined)
  })

  it('#188: G01 shows on the press, while G05 is checked, not only once the core loads', async () => {
    const { launch, session } = setup()
    let release!: (play: boolean) => void
    bridge.clearToLaunch.mockImplementationOnce(
      () => new Promise<boolean>(resolve => (release = resolve)),
    )
    const opening = launch.openLibraryGame(minish)
    // Nothing awaited yet: the scene is already there, over the game's colour.
    expect(flow.launching).toEqual({ title: minish.title, colour: minish.colour, game: minish })
    expect(bridge.libraryOpen).not.toHaveBeenCalled()
    release(true)
    await opening
    expect(flow.launching).toBeNull()
    expect(session.begin).toHaveBeenCalledWith(info('MINISH'), minish, 'play')

    // «Annulla» on G05: the scene goes, back where the user was.
    bridge.clearToLaunch.mockImplementationOnce(
      () => new Promise<boolean>(resolve => (release = resolve)),
    )
    const refused = launch.openLibraryGame(minish)
    expect(flow.launching).not.toBeNull()
    release(false)
    await refused
    expect(flow.launching).toBeNull()
    expect(bridge.libraryOpen).toHaveBeenCalledOnce()
  })

  it('«Pronto»: the game is held still behind the scene and begins only once it has dived', async () => {
    const { launch, session } = setup()
    let atBegin: unknown = 'not begun'
    session.begin.mockImplementationOnce(async () => {
      atBegin = flow.launching
    })
    let readyWhilePausing: boolean | undefined
    bridge.setPaused.mockImplementationOnce(async () => {
      readyWhilePausing = flow.launching?.ready
    })
    await launch.openLibraryGame(minish)
    // Held before «Pronto» shows, so nothing is played unseen during the dive.
    expect(readyWhilePausing).toBeUndefined()
    expect(bridge.setPaused).toHaveBeenCalledExactlyOnceWith(true)
    // The scene gone (dived) when the session begins.
    expect(atBegin).toBeNull()
  })

  it('the controllers are the interface’s during the dive: the pause shortcut cannot let it go', async () => {
    const { launch, session } = setup()
    let menuAtBegin: unknown[] | undefined
    session.begin.mockImplementationOnce(async () => {
      menuAtBegin = bridge.setMenuOpen.mock.calls.map(c => c[0])
    })
    await launch.openLibraryGame(minish)
    // Given to the interface before the dive (`begin` gives them back to the game).
    expect(menuAtBegin).toEqual([true])
  })

  it("the last game's leftovers go before the core opens, not after its first events", async () => {
    const { launch, session } = setup()
    const order: string[] = []
    session.prepare.mockImplementation(() => order.push('prepare'))
    bridge.libraryOpen.mockImplementation(async () => {
      order.push('open')
      return info('MINISH')
    })
    session.begin.mockImplementation(async () => {
      order.push('begin')
    })
    await launch.openLibraryGame(minish)
    expect(order).toEqual(['prepare', 'open', 'begin'])
  })

  it('the window closed during the scene: nothing begins, G01 stays under G14 until the close ends', async () => {
    const { launch, session } = setup()
    // The quit arrives while the scene holds the game for its dive.
    bridge.setPaused.mockImplementationOnce(async () => {
      flow.ending = true
    })
    let ran: boolean | undefined
    const opening = launch.openLibraryGame(minish).then(() => (ran = true))
    await vi.waitFor(() => expect(bridge.setPaused).toHaveBeenCalled())
    await new Promise(r => setTimeout(r, 0))
    expect(ran).toBeUndefined()
    expect(flow.launching?.title).toBe(minish.title)
    flow.ending = false
    await opening
    expect(session.begin).not.toHaveBeenCalled()
    expect(flow.launching).toBeNull()
  })

  it('ready while EmuDome is in the background (bgpause on): held until it is back, then begins', async () => {
    const { launch, session } = setup()
    const focus = vi.spyOn(document, 'hasFocus').mockReturnValue(false)
    const opening = launch.openLibraryGame(minish)
    await vi.waitFor(() => expect(bridge.readSetting).toHaveBeenCalledWith('general.bgpause'))
    await new Promise(r => setTimeout(r, 0))
    expect(session.begin).not.toHaveBeenCalled()
    // Held still all the while: the scene's pause, nothing let go.
    expect(bridge.setPaused).toHaveBeenCalledExactlyOnceWith(true)
    focus.mockReturnValue(true)
    window.dispatchEvent(new Event('focus'))
    await opening
    expect(session.begin).toHaveBeenCalledOnce()
  })

  it('with bgpause off, a game ready in the background begins at once', async () => {
    const { launch, session } = setup()
    vi.spyOn(document, 'hasFocus').mockReturnValue(false)
    bridge.readSetting.mockResolvedValue({ key: 'general.bgpause', value: false })
    await launch.openLibraryGame(minish)
    expect(session.begin).toHaveBeenCalledOnce()
  })

  it('a second launch while one is opening is dropped', async () => {
    const { launch, session } = setup()
    const first = launch.openLibraryGame(minish)
    const second = launch.openFile('C:/roms/kirby.gba')
    await Promise.all([first, second])
    expect(bridge.libraryOpen).toHaveBeenCalledOnce()
    expect(bridge.openGame).not.toHaveBeenCalled()
    expect(session.begin).toHaveBeenCalledOnce()
    // Once it ended, the next one opens.
    await launch.openFile('C:/roms/kirby.gba')
    expect(bridge.openGame).toHaveBeenCalledWith('C:/roms/kirby.gba')
  })

  it('answers the resume question: from the newest save, or from where the game starts', async () => {
    const { launch, session } = setup()
    session.game.value = { newestSave: 103 } as GameInfo
    flow.resumeAsk = true
    await launch.answerResume(ResumeAnswer.Resume)
    expect(flow.resumeAsk).toBe(false)
    expect(bridge.loadState).toHaveBeenCalledWith(103)
    expect(bridge.setPaused).toHaveBeenCalledWith(false)

    vi.clearAllMocks()
    flow.resumeAsk = true
    await launch.answerResume(ResumeAnswer.GameSave)
    expect(bridge.loadState).not.toHaveBeenCalled()
    expect(bridge.setPaused).toHaveBeenCalledWith(false)
    expect(session.close).not.toHaveBeenCalled()
  })

  it('«Riprendi» from a newest save that is one of the user’s slots loads that slot', async () => {
    const { launch, session } = setup()
    session.game.value = { newestSave: 2 } as GameInfo
    flow.resumeAsk = true
    await launch.answerResume(ResumeAnswer.Resume)
    expect(bridge.loadState).toHaveBeenCalledWith(2)
    expect(bridge.setPaused).toHaveBeenCalledWith(false)
  })

  it('«Torna alla libreria» closes the game writing nothing, loading nothing, never playing', async () => {
    const { launch, session } = setup()
    session.game.value = { newestSave: 103 } as GameInfo
    flow.resumeAsk = true
    await launch.answerResume(ResumeAnswer.Library)
    expect(flow.resumeAsk).toBe(false)
    expect(session.close).toHaveBeenCalledExactlyOnceWith('nothing')
    expect(bridge.loadState).not.toHaveBeenCalled()
    expect(bridge.setPaused).not.toHaveBeenCalled()
  })

  it('a resume whose save cannot load says so and plays on', async () => {
    const { launch, session, toasts } = setup()
    session.game.value = { newestSave: 0 } as GameInfo
    bridge.loadState.mockRejectedValueOnce({ code: 'stateInvalid', params: { slot: 0 } })
    await launch.answerResume(ResumeAnswer.Resume)
    expect(toasts.failWith).toHaveBeenCalledWith({ code: 'stateInvalid', params: { slot: 0 } })
    expect(bridge.setPaused).toHaveBeenCalledWith(false)
  })

  it('E11: leaving the crash dialog ends the game even when Rust cannot let go of it', async () => {
    const { launch, session, toasts } = setup()
    flow.crashed = { console: 'gba', at: null, detail: '' }
    bridge.abandonGame.mockRejectedValueOnce(new Error('ipc'))
    await launch.crashToLibrary()
    expect(flow.crashed).toBeNull()
    expect(session.end).toHaveBeenCalledOnce()
    expect(toasts.failWith).toHaveBeenCalledWith(new Error('ipc'))
  })

  describe('E04: the in-game save cannot be read', () => {
    it('shows E04 with the newest backup instead of G02', async () => {
      const { launch } = setup()
      bridge.libraryOpen.mockRejectedValueOnce(unreadable)
      await launch.openLibraryGame(minish)
      expect(flow.saveBroken).toEqual({ title: minish.title, backupAt: 1700 })
      expect(flow.startError).toBeNull()
    })

    it('«Usa il backup» restores the newest backup of the game Rust named, then opens it again', async () => {
      const { launch, session } = setup()
      bridge.libraryOpen.mockRejectedValueOnce(unreadable)
      await launch.openLibraryGame(minish)
      await launch.useLatestBackup()
      expect(flow.saveBroken).toBeNull()
      expect(bridge.restoreLatest).toHaveBeenCalledWith(minish.id)
      // Opened again as it was started («Gioca»).
      expect(session.begin).toHaveBeenCalledWith(info('MINISH'), minish, 'play')
    })

    it('a backup that cannot be restored shows G02 and opens nothing', async () => {
      const { launch, session } = setup()
      bridge.openGame.mockRejectedValueOnce(kirbyUnreadable)
      await launch.openFile('C:/roms/kirby.gba')
      bridge.restoreLatest.mockRejectedValueOnce({ code: 'io' })
      await launch.useLatestBackup()
      expect(bridge.restoreLatest).toHaveBeenCalledWith('gba:0c')
      expect(flow.startError).toEqual({
        title: 'kirby',
        reason: errorText({ code: 'io' }),
        ...noFile,
      })
      expect(bridge.openGame).toHaveBeenCalledOnce()
      expect(session.begin).not.toHaveBeenCalled()
    })

    it('«Gioca senza salvataggio» opens the same game again, without restoring', async () => {
      const { launch, session } = setup()
      bridge.openGame.mockRejectedValueOnce(unreadable)
      await launch.openFile('C:/roms/kirby.gba')
      await launch.playWithoutSave()
      expect(bridge.restoreLatest).not.toHaveBeenCalled()
      expect(bridge.openGame).toHaveBeenCalledTimes(2)
      expect(session.begin).toHaveBeenCalledOnce()
    })

    it('«Apri la cartella» opens the folder of the game Rust named and keeps the dialog', async () => {
      const { launch } = setup()
      bridge.libraryOpen.mockRejectedValueOnce(unreadable)
      await launch.openLibraryGame(minish)
      await launch.openBrokenFolder()
      expect(bridge.openSavesFolder).toHaveBeenCalledWith(minish.id)
      expect(flow.saveBroken?.opening).toBe(false)
      expect(bridge.openGame).not.toHaveBeenCalled()
    })

    it('a folder that cannot be opened is reported and the dialog stays', async () => {
      const { launch, toasts } = setup()
      bridge.libraryOpen.mockRejectedValueOnce(unreadable)
      await launch.openLibraryGame(minish)
      bridge.openSavesFolder.mockRejectedValueOnce({ code: 'storageFolderUnavailable' })
      await launch.openBrokenFolder()
      expect(toasts.failWith).toHaveBeenCalledWith({ code: 'storageFolderUnavailable' })
      expect(flow.saveBroken).not.toBeNull()
    })

    it('closing E04 forgets the game: its buttons then do nothing', async () => {
      const { launch } = setup()
      bridge.openGame.mockRejectedValueOnce(unreadable)
      await launch.openFile('C:/roms/kirby.gba')
      launch.closeBroken()
      expect(flow.saveBroken).toBeNull()
      await launch.useLatestBackup()
      await launch.playWithoutSave()
      expect(bridge.restoreLatest).not.toHaveBeenCalled()
      expect(bridge.openGame).toHaveBeenCalledOnce()
    })
  })

  describe('E11: the emulator stopped', () => {
    it('«Torna alla libreria» abandons the game and ends the session', async () => {
      const { launch, session } = setup()
      flow.crashed = { console: 'gba', at: null, detail: '' }
      await launch.crashToLibrary()
      expect(flow.crashed).toBeNull()
      expect(bridge.abandonGame).toHaveBeenCalledOnce()
      expect(session.end).toHaveBeenCalledOnce()
    })

    it('«Riprendi» opens the last game again from its auto quick save, under the running title', async () => {
      const { launch, session } = setup()
      await launch.openLibraryGame(minish)
      session.game.value = info('MINISH')
      flow.crashed = { console: 'gba', at: 1, detail: '' }
      let titleWhileLoading: string | undefined
      bridge.libraryOpen.mockImplementationOnce(async () => {
        titleWhileLoading = flow.launching?.title
        return info('MINISH')
      })
      await launch.crashResume()
      expect(flow.crashed).toBeNull()
      expect(bridge.abandonGame).toHaveBeenCalledOnce()
      expect(session.end).toHaveBeenCalledOnce()
      expect(titleWhileLoading).toBe('MINISH')
      expect(session.begin).toHaveBeenLastCalledWith(info('MINISH'), minish, 'newest')
    })

    it('«Riprendi» after a launch from a slot opens from the newest save, not that slot', async () => {
      const { launch, session } = setup()
      await launch.openLibraryGame(minish, 3)
      session.game.value = info('MINISH')
      flow.crashed = { console: 'gba', at: 1, detail: '' }
      await launch.crashResume()
      expect(bridge.libraryOpen).toHaveBeenLastCalledWith(minish.id, undefined)
      expect(session.begin).toHaveBeenLastCalledWith(info('MINISH'), minish, 'newest')
    })

    it('«Riprendi» with no game opened yet only abandons', async () => {
      const { launch, session } = setup()
      await launch.crashResume()
      expect(session.end).toHaveBeenCalledOnce()
      expect(session.begin).not.toHaveBeenCalled()
    })

    it('«Copia i dettagli» copies the crash detail and says so; a refused clipboard says why', async () => {
      const { launch, toasts } = setup()
      const writeText = vi.fn<(text: string) => Promise<void>>(async () => {})
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
      flow.crashed = { console: 'gba', at: null, detail: 'MINISH · mgba' }
      await launch.crashCopy()
      expect(writeText).toHaveBeenCalledWith('MINISH · mgba')
      expect(toasts.notify).toHaveBeenCalledWith(i18n.global.t('flow.detailsCopied'))

      writeText.mockRejectedValueOnce(new Error('denied'))
      await launch.crashCopy()
      expect(toasts.failWith).toHaveBeenCalledWith(new Error('denied'))
    })
  })
})
