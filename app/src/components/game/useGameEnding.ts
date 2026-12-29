// How a game ends: G14 «Chiusura» (closed on purpose, the auto quick save and the in-game save
// first), or E11 (the emulator stopped, or stopped answering), found by the stats poll that also
// feeds the HUD and E12 «lento».
import { onUnmounted } from 'vue'
import { emu, LAST_SLOT, type ExitSave, type Stats } from '@/emu'
import { ignore, reportError } from '@/lib/errors'
import {
  asksBeforeClose,
  CloseAnswer,
  exitSaveOf,
  quickSlotOf,
  resumePoint,
  savedOnClose,
} from './closeAsk'
import { CLOSE_DONE_MS } from '@/design-system/components/game-open'
import { flow, sample } from './gameFlow'
import { crashReport } from './session'
import type { GameState } from './gameState'

/** How long G14 «Chiusura» stays at least, so it can be read. */
const CLOSING_MIN_MS = 400
/** How often the stats are read while a game is open (HUD, E11 and E12 watchdogs). */
const STATS_EVERY_MS = 500

export function useGameEnding(state: GameState) {
  const { game, menuOpen, paused, stats } = state
  // True while closing on purpose: the core's `stopped` event is then expected.
  let closingNow = false
  // The answer «Chiudere senza salvare?» waits for.
  let answer: ((a: CloseAnswer) => void) | null = null

  /** The game is gone (closed, or abandoned after E11): back to the shell. */
  function end() {
    game.value = null
    // A question still open goes with the game.
    answerClose(CloseAnswer.Cancel)
  }

  /** The user's answer to «Chiudere senza salvare?». */
  function answerClose(a: CloseAnswer) {
    const waiting = answer
    answer = null
    waiting?.(a)
  }

  /** A request in hand (its stats read, the question, the close): a second press is ignored. */
  let deciding = false
  /**
   * The quick menu's «Chiudi il gioco» (desktop, TV, the phone's strip) and the search's other
   * game: with progress not in a quick save (Rust's `Stats.unsaved`) «Chiudere senza salvare?»
   * first, then G14. «Salva e chiudi» closes writing the auto quick save, «Chiudi senza salvare»
   * leaving it as it is; with nothing to ask the close follows `saves.autoexit`. True once the
   * game closed; false when it stays open (the question's «Annulla», the game gone meanwhile).
   */
  async function requestClose(): Promise<boolean> {
    if (deciding) return false
    deciding = true
    try {
      return await decideClose()
    } finally {
      deciding = false
    }
  }

  async function decideClose(): Promise<boolean> {
    const playing = game.value
    if (!playing || flow.closeAsk || flow.ending) return false
    let now: Stats | null = null
    try {
      now = await emu.stats()
    } catch (e) {
      // Only the bridge can fail: asked all the same (closeAsk.ts).
      reportError(e)
    }
    if (game.value !== playing) return false
    if (!asksBeforeClose(now, playing.autosaveOnExit)) {
      await close()
      return true
    }
    const asked = await readQuestion()
    if (game.value !== playing) return false
    flow.closeAsk = asked
    const chosen = await new Promise<CloseAnswer>(r => (answer = r))
    flow.closeAsk = null
    const exit = exitSaveOf(chosen)
    if (game.value !== playing || exit === null) return false
    await close(exit)
    return true
  }

  /** What the question names: the newest save of the slots list the quick menu reads too (every
   * automatic save and every slot of the user's) and the quick slot «Salva e chiudi» writes. What
   * cannot be read is reported, and the question does not say it. */
  async function readQuestion() {
    const orNull = <T>(read: Promise<T>) =>
      read.catch((e: unknown) => {
        reportError(e)
        return null
      })
    const [slots, current] = await Promise.all([
      orNull(emu.listSlots(LAST_SLOT)),
      orNull(emu.controls.currentSlot()),
    ])
    return { resume: resumePoint(slots), quick: quickSlotOf(slots, current) }
  }

  /**
   * G14: the state the close writes, if any, and the in-game save, then back to the section you
   * came from. `exit` is what the close saves (Rust's `ExitSave`): `setting` follows
   * `saves.autoexit`.
   */
  async function close(exit: ExitSave = 'setting') {
    if (!game.value) return
    flow.closing = {
      title: game.value.title,
      saved: savedOnClose(exit, game.value.autosaveOnExit, flow.resumeAsk),
      game: state.playingGame.value,
    }
    flow.closePhase = null
    flow.closeSteps = []
    flow.savedAt = null
    menuOpen.value = false
    closingNow = true
    const shown = Date.now()
    try {
      await emu.closeGame(exit)
    } catch (e) {
      // Only the bridge can fail (`close_game` answers nothing): back to the shell all the same.
      reportError(e)
    } finally {
      await new Promise(r => window.setTimeout(r, closingLeft(exit, shown, Date.now())))
      closingNow = false
      flow.closing = null
      end()
    }
  }

  /** How long G14 stays once the close is done: long enough to read, never longer than the work;
   * after «Salvato» the whole party (`CLOSE_DONE_MS` from `saved`, Rust ends the close sooner);
   * nothing when nothing is written («Torna alla libreria» from the resume question, which draws
   * no party). */
  function closingLeft(exit: ExitSave, shown: number, now: number): number {
    if (exit === 'nothing') return 0
    const read = shown + CLOSING_MIN_MS
    const party = flow.savedAt === null ? 0 : flow.savedAt + CLOSE_DONE_MS
    return Math.max(0, read - now, party - now)
  }

  /** E11: the emulator stopped, or stopped answering. */
  function crashed() {
    if (!game.value || flow.crashed) return
    menuOpen.value = false
    flow.crashed = crashReport(game.value, stats.value, new Date())
  }

  /** The core stopped: E11, unless the game is being closed on purpose (here or by the flow). */
  function stopped() {
    if (!closingNow && !flow.ending) crashed()
  }

  /** One read of the stats; dropped if the game changed meanwhile. */
  async function poll() {
    const playing = game.value
    if (!playing) return
    const s = await emu.stats()
    if (game.value !== playing) return
    stats.value = s
    const running =
      !paused.value && !menuOpen.value && !flow.resumeAsk && !flow.crashed && !flow.ending
    // E12 is an indicator, not a question: the watchdogs keep running under it, and its end is seen.
    const seen = sample(s, running)
    if (seen === 'hang') crashed()
    else if (seen === 'slow') flow.slow = { fps: s.emuFps, target: s.targetFps }
    else if (seen === 'recovered') flow.slow = null
  }

  /**
   * The stats poll: the HUD's FPS, and the E11 / E12 watchdogs while the game should run. One read
   * at a time: a slow answer is not overtaken by the next tick.
   */
  let statsTimer: number | undefined
  let polling = false
  function watchStats() {
    statsTimer = window.setInterval(() => {
      if (polling) return
      polling = true
      // Logged only: `stats` cannot fail in Rust (it reads shared memory, a hung core included),
      // so a failure is the bridge's, and the next tick asks again.
      ignore(
        poll().finally(() => (polling = false)),
        'stats read failed',
      )
    }, STATS_EVERY_MS)
  }
  onUnmounted(() => window.clearInterval(statsTimer))

  return {
    end,
    close,
    requestClose,
    answerClose,
    crashed,
    stopped,
    watchStats,
  }
}
