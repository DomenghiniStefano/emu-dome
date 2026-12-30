// Opening a game (a file, a library game, the one given at startup) through the game flow:
// G01 from the press until the core loaded (G05 asked over it), G02 if it cannot start, E04 if its in-game save is unreadable, the
// resume question, and starting again after E11.
import { onUnmounted } from 'vue'
import { useI18n } from '@/i18n/typed'
import { emu, type GameId, type GameInfo, type LibraryGame } from '@/emu'
import { report, reportError } from '@/lib/errors'
import { readSetting } from '@/lib/settingsModel'
import { clearToLaunch } from '@/components/cloud/cloudState'
import { flow, ResumeAnswer, untilClosed, untilDived } from './gameFlow'
import { inFront, untilInFront } from './inFront'
import { launchFailure, startProblem, type Launch, type Opened } from './launch'
import type { StartedBy } from './resume'
import type { GameSession } from './useGameSession'
import type { Toasts } from '@/composables/useToasts'

/**
 * Where a library game starts: a quick save's slot (Saves, V03 «Apri il gioco e carica»), or
 * `newest`, its newest save as Rust finds it once the game opened (after the Drive pull:
 * `GameInfo.newestSave`), the library's «Riprendi».
 */
export type StartAt = number | 'newest'

export function useGameLaunch(session: GameSession, toasts: Toasts) {
  const { t } = useI18n()

  // The last game opened, to open it again after the emulator stopped (E11).
  let last: Launch | null = null
  // E04: the game whose in-game save was set aside (its key, from Rust), to open again after
  // restoring a backup.
  let broken: { launch: Launch; game: GameId } | null = null

  // One launch at a time: a second one (a double click, the startup game still opening) is
  // dropped rather than racing the first to the core. Settles when the one under way ends
  // (a game arriving from outside waits for it); null with none.
  let starting: Promise<void> | null = null

  /** Opens the game; resolves whether it runs. `before`: a question first (G05), inside the one
   * launch at a time and under G01; false opens nothing. */
  async function start(launch: Launch, before?: () => Promise<boolean>): Promise<boolean> {
    if (starting) return false
    let ended!: () => void
    starting = new Promise<void>(resolve => (ended = resolve))
    try {
      const info = await load(launch, before)
      if (!info) return false
      last = launch
      const { opened } = launch
      // The game runs from here: what fails now (the auto quick save, the pause for the resume
      // question) is told over it, never as G02 «could not start».
      try {
        await session.begin(info, opened.kind === 'library' ? opened.game : null, launch.by)
      } catch (e) {
        toasts.failWith(e)
      }
      return true
    } finally {
      starting = null
      ended()
    }
  }

  /**
   * G01 from the press (#188): set before anything is awaited, so the check before the open (G05,
   * a Drive request) and the core's load are one wait on screen. «Annulla» on G05 takes it away:
   * back where the user was.
   */
  async function load(launch: Launch, before?: () => Promise<boolean>): Promise<GameInfo | null> {
    const { title, colour, opened } = launch
    flow.launching = { title, colour, game: opened.kind === 'library' ? opened.game : null }
    try {
      if (before && !(await before())) return null
      session.prepare()
      const info = await openCore(launch)
      if (!info) return null
      if (!flow.ending) await showReady()
      if (!flow.ending) await whenInFront()
      // The window closed or the app quit during the scene: nothing begins. G01 stays under G14
      // (named by it) until the close is over; Rust writes the in-game save only.
      if (flow.ending) {
        await untilClosed()
        return null
      }
      return info
    } finally {
      flow.launching = null
    }
  }

  /** G01 «Pronto»: the scene dives into the cover (never before 2.1 s from its start, GameOpen's
   * gate) and the game shows once it has; until then the core is held still, so nothing is
   * played unseen. `session.begin` lets it go (or keeps it for the resume question). */
  async function showReady() {
    try {
      await emu.setPaused(true)
      // The interface has the controllers meanwhile, as in the quick menu: no button reaches the
      // game, and the pause shortcut (L3 + A, Rust's) does not let it go before the dive ends.
      await emu.setMenuOpen(true)
    } catch (e) {
      toasts.failWith(e)
    }
    if (flow.launching) flow.launching.ready = true
    await untilDived()
  }

  /**
   * `general.bgpause` (Rust pauses a running game while EmuDome is not in front): a game ready
   * while EmuDome is in the background (another window, Android's Home) stays held behind the
   * scene until it is back, then begins. Rust cannot do it here: the game is already paused (the
   * scene's hold), so its background pause sees nothing to pause and `begin` would let it run.
   */
  async function whenInFront() {
    if (inFront()) return
    let pauses = true
    try {
      pauses = (await readSetting('general.bgpause'))?.value !== false
    } catch (e) {
      // Not known: held as with the setting on (its default), and said.
      reportError(e)
    }
    if (pauses) await untilInFront()
  }

  /** The core loads the game; a failure is G02, or E04 for an unreadable save. */
  async function openCore(launch: Launch): Promise<GameInfo | null> {
    const { opened, title } = launch
    try {
      return opened.kind === 'path'
        ? await emu.openGame(opened.path)
        : await emu.library.open(opened.game.id, opened.slot)
    } catch (e) {
      const failure = launchFailure(e)
      if (failure.kind === 'saveBroken') {
        broken = { launch, game: failure.game }
        flow.saveBroken = { title, backupAt: failure.backupAt }
      } else {
        flow.startError = { title, ...failure.problem }
      }
      return null
    }
  }

  /** A file: the one given, else the one the user picks among the extensions Rust opens. */
  async function openFile(given?: string) {
    const path = given ?? (await pickFile())
    if (typeof path !== 'string') return
    await start({
      opened: { kind: 'path', path },
      title: await titleOf(path),
      colour: null,
      by: 'none',
    })
  }

  /** Rust picks (the desktop's dialog, Android's document picker) and checks the extension. */
  async function pickFile(): Promise<string | null> {
    try {
      return await emu.pickGameFile(t('library.dialogFilter'))
    } catch (e) {
      toasts.failWith(e)
      return null
    }
  }

  /** The file's title from Rust (a document's display name, never its URI). */
  async function titleOf(path: string): Promise<string> {
    try {
      return (await emu.gameFileTitle(path)) ?? t('flow.untitledGame')
    } catch (e) {
      // Only the title of G01 / G02: the open itself still runs and reports its own error.
      console.warn('game file title', e)
      return t('flow.untitledGame')
    }
  }

  /**
   * A game from the library (L01). With a slot (V03 «Apri il gioco e carica») the game starts from
   * that quick save: the session loads it as its start's load, so the resume question is not asked
   * and its line in the quick menu shows once (#257). With `newest` (the library's «Riprendi») it
   * resumes from its newest save, read after the Drive pull; with none («Gioca», a search result)
   * from where the game starts, never asking where to resume: the user chose.
   */
  async function openLibraryGame(g: LibraryGame, at?: StartAt) {
    await openFromLibrary(g, at ?? 'play')
  }

  /** A library game, started as `by` says (the resume question only without a choice). */
  async function openFromLibrary(g: LibraryGame, by: StartedBy) {
    const slot = typeof by === 'number' ? by : undefined
    await start(
      { opened: { kind: 'library', game: g, slot }, title: g.title, colour: g.colour, by },
      // G05 (#31): open on another device → asked first; «Annulla» opens nothing.
      () => clearToLaunch(g),
    )
  }

  /**
   * Another library game while one is open (the search from the quick menu, #32): the open one
   * closes as «Chiudi il gioco» does («Chiudere senza salvare?» first when there is progress not
   * in a quick save, then G14, the close flow #86 with its «Wait» / «Close anyway»), then this
   * one opens; nothing opens when the open one stays («Annulla»).
   */
  async function switchToLibraryGame(g: LibraryGame) {
    if (!(await session.requestClose())) return
    await openFromLibrary(g, 'none')
  }

  /** The game given on the command line, if any; else, with `general.start` = «last game», the
   * library game played last (Rust decides, and answers none when a game was given). */
  async function openStartupGame() {
    const path = await emu.startupGame()
    if (path) return openFile(path)
    const last = await emu.startupLastGame()
    if (last) await openFromLibrary(last, 'none')
  }

  // The newest game that reached the running app and is waiting for the open game to close.
  let arrived: string | null = null
  // The close question is in hand for an earlier arrival: a newer one only replaces `arrived`.
  let asking = false

  /**
   * A game that reached the running app from outside (Android's «Open with», `emu://open-game`):
   * opened as the startup game is, once a launch under way has ended. With a game open its close question comes first (the same as
   * another game from the search); «Annulla» drops the request. A newer arrival while the
   * question is up replaces the older one (rule 7): the question is asked once, for the latest.
   */
  async function openArrivedGame(path: string) {
    arrived = path
    if (asking) return
    asking = true
    try {
      while (starting) await starting
      if (session.game.value && !(await session.requestClose())) {
        arrived = null
        return
      }
      const game = arrived
      arrived = null
      if (game) await openFile(game)
    } finally {
      asking = false
    }
  }

  let stopArrived: (() => void) | null = null
  /** Listens to `emu://open-game` for the life of the app. */
  async function listenArrivedGames() {
    stopArrived = await emu.onOpenGame(path => report(openArrivedGame(path)))
  }
  onUnmounted(() => stopArrived?.())

  /** «Riprendere da dove eri?» answered. «Torna alla libreria» closes the game writing nothing
   * at all (`nothing`: no state, no automatic save whatever `saves.autoexit` says, not the
   * in-game save): nothing was played. */
  async function answerResume(answer: ResumeAnswer) {
    flow.resumeAsk = false
    if (answer === ResumeAnswer.Library) {
      await session.close('nothing')
      return
    }
    try {
      const newest = session.game.value?.newestSave ?? null
      if (answer === ResumeAnswer.Resume && newest !== null) await session.resumeFromSave(newest)
    } catch (e) {
      toasts.failWith(e)
    }
    // Played on even when the save could not be loaded: the game is open.
    try {
      await emu.setPaused(false)
    } catch (e) {
      toasts.failWith(e)
    }
  }

  // ---- E04: the in-game save cannot be read ----
  function takeBroken(): { launch: Launch; game: GameId } | null {
    const b = broken
    flow.saveBroken = null
    broken = null
    return b
  }
  /** «Usa il backup di …»: the newest backup becomes the in-game save, then the game opens. */
  async function useLatestBackup() {
    // The dialog stays up while the backup is copied in (its button turns), then the game opens.
    if (!broken || flow.saveBroken?.busy) return
    const b = broken
    if (flow.saveBroken) flow.saveBroken.busy = true
    try {
      await emu.saves.restoreLatest(b.game)
    } catch (e) {
      takeBroken()
      flow.startError = { title: b.launch.title, ...startProblem(e) }
      return
    }
    takeBroken()
    await start(b.launch)
  }
  /** «Gioca senza salvataggio»: the unreadable save is already set aside, so the game opens
   * without one. */
  async function playWithoutSave() {
    if (flow.saveBroken?.busy) return
    const b = takeBroken()
    if (b) await start(b.launch)
  }
  const closeBroken = () => void takeBroken()
  /** «Apri la cartella»: the folder with the game's saves in the file manager; the dialog stays. */
  async function openBrokenFolder() {
    if (!broken || flow.saveBroken?.opening) return
    const { game } = broken
    if (flow.saveBroken) flow.saveBroken.opening = true
    try {
      await emu.saves.openFolder(game)
    } catch (e) {
      toasts.failWith(e)
    } finally {
      if (flow.saveBroken) flow.saveBroken.opening = false
    }
  }

  // ---- E11: the emulator stopped ----
  /** Lets go of the stopped core and leaves the game, whether or not Rust could let go: the
   * user is never kept on the crash dialog. */
  async function leaveCrashed() {
    flow.crashed = null
    try {
      await emu.abandonGame()
    } catch (e) {
      toasts.failWith(e)
    } finally {
      session.end()
    }
  }
  const crashToLibrary = () => leaveCrashed()
  /** «Riprendi dal salvataggio automatico»: the same game again, from its newest save (not the
   * slot the stopped launch started from, if it named one). */
  async function crashResume() {
    const again = last
    const title = session.game.value?.title ?? ''
    await leaveCrashed()
    if (!again) return
    const opened: Opened =
      again.opened.kind === 'library' ? { kind: 'library', game: again.opened.game } : again.opened
    await start({ ...again, opened, title, by: 'newest' })
  }
  async function crashCopy() {
    try {
      await navigator.clipboard.writeText(flow.crashed?.detail ?? '')
      toasts.notify(t('flow.detailsCopied'))
    } catch (e) {
      toasts.failWith(e)
    }
  }

  return {
    openFile,
    openLibraryGame,
    switchToLibraryGame,
    openStartupGame,
    openArrivedGame,
    listenArrivedGames,
    answerResume,
    useLatestBackup,
    playWithoutSave,
    closeBroken,
    openBrokenFolder,
    crashToLibrary,
    crashResume,
    crashCopy,
  }
}
