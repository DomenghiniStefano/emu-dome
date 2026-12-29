// The game flow around the emulator (step 4, boards «Stati» G01 G02 G06 G13 G14 and «Errori»
// E11 E12): what is on screen while a game starts, fails, runs, closes, stops or runs slow.
// App.vue drives it (open / close / stats / events); GameFlowOverlays.vue draws it.
import { reactive, watch } from 'vue'
import type { ClosingPhase, ClosingStep, ConsoleId, LibraryGame, Stats } from '@/emu'
import type { QuickSlot, ResumePoint } from './closeAsk'
import type { StartProblem } from './launch'

/** The answers of «Riprendere da dove eri?» (ResumeDialog). */
export const ResumeAnswer = {
  /** «Riprendi»: the newest save loads, then the game plays. */
  Resume: 'resume',
  /** «Ricomincia dal salvataggio del gioco»: the game boots as a console would, nothing loads (its own saves are
   * picked inside it). */
  GameSave: 'gameSave',
  /** B or the ×, «Torna alla libreria»: the game closes writing nothing at all. */
  Library: 'library',
} as const
export type ResumeAnswer = (typeof ResumeAnswer)[keyof typeof ResumeAnswer]

/** E12: this long under 90 % of the target FPS at 1× → slow (the HUD's indicator, a Snackbar
 * with a lighter preset); this long back at speed → recovered, so the indicator does not blink. */
export const SLOW_MS = 10_000
/** G06: the hint shows on the first few games only. */
const HINT_GAMES = 3
const HINT_KEY = 'emudome.menuHintShown'

export const flow = reactive({
  /** G01: the game is starting (title, cover colour, the library game whose cover the scene
   * builds: none for a file). `ready`: the core loaded, the scene dives into the cover (`is-ready`)
   * and the game shows once it has (`sceneDived`). */
  launching: null as null | {
    title: string
    colour: string | null
    game: LibraryGame | null
    ready?: boolean
  },
  /** G02: the game could not start: why, and the file or folder it is about. */
  startError: null as null | ({ title: string } & StartProblem),
  /** E04: the in-game save could not be read and was set aside; `backupAt` = newest backup.
   * `busy`: «Usa il backup» is copying the backup in (its button turns, the others wait).
   * `opening`: «Apri la cartella» is asking the file manager (its button turns). */
  saveBroken: null as null | {
    title: string
    backupAt: number | null
    busy?: boolean
    opening?: boolean
  },
  /** A quick menu action sent to the core and not answered yet: «Carica» and «Annulla il
   * caricamento» (the menu's button turns), «Riavvia» (the core restarts). Null when none. */
  menuAction: null as null | 'load' | 'undoLoad' | 'restart',
  /** G06: «Esc o Home per il menu rapido», fades after 4 s. */
  hint: false,
  /** «Riprendere da dove eri?» asked at start (`saves.resume` = ask, a save exists, the game
   * started without a choice: resume.ts). */
  resumeAsk: false,
  /** G14: closing (the state the close writes: an automatic save, the quick slot or none; the
   * in-game save, unless `nothing`: the files are left as they were; the library game whose cover
   * the scene takes back, none for a file). */
  closing: null as null | {
    title: string
    saved: 'auto' | 'quick' | 'nothing' | null
    game: LibraryGame | null
  },
  /** The close flow's phase (`emu://closing`, useClosing), `closed` keeping the one before it: G14's
   * scene state. */
  closePhase: null as Exclude<ClosingPhase, 'closed'> | null,
  /** The exit writes `emu://closing` has named in this close, in the order they started (the
   * last one runs): G14's «1 di 2». Replaced whole. */
  closeSteps: [] as ClosingStep[],
  /** When that phase became `saved` (ms): G14's party runs from there, `CLOSE_DONE_MS` long. */
  savedAt: null as number | null,
  /** «Chiudere senza salvare?» (closeAsk.ts): `resume` = the save the next open resumes from,
   * `quick` = the slot «Salva e chiudi» writes; the text names both. */
  closeAsk: null as null | { resume: ResumePoint; quick: QuickSlot | null },
  /** The close flow runs (#86, `emu://closing`: the window, the app or the game closing). */
  ending: false,
  /** E11: the emulator stopped. `at` = Unix ms of the last auto quick save, if any. */
  crashed: null as null | { console: ConsoleId; at: number | null; detail: string },
  /** E12: slower than normal. */
  slow: null as null | { fps: number; target: number },
})

// ---- G01: the opening scene's dive ----
/** The longest the dive can take once the game is ready: GameOpen's gate (2.1 s from the scene's
 * start) and its dive (1.15 s), with room. Past it the game shows all the same, so a scene that
 * never reports its dive cannot keep every next launch out. */
const DIVE_LIMIT_MS = 4000
let diveEnded: (() => void) | null = null

/** GameOpen's `dived`: the scene has become the game's screen. */
export function sceneDived() {
  const ended = diveEnded
  diveEnded = null
  ended?.()
}

/** Waits for the opening scene's dive (`sceneDived`), at most `DIVE_LIMIT_MS`. */
export function untilDived(): Promise<void> {
  return new Promise(resolve => {
    const limit = window.setTimeout(sceneDived, DIVE_LIMIT_MS)
    diveEnded = () => {
      window.clearTimeout(limit)
      resolve()
    }
  })
}

/** Resolves once the close flow is over (`flow.ending` false again); at once when none runs. */
export function untilClosed(): Promise<void> {
  if (!flow.ending) return Promise.resolve()
  return new Promise(resolve => {
    const stop = watch(
      () => flow.ending,
      ending => {
        if (ending) return
        stop()
        resolve()
      },
    )
  })
}

// ---- Watchdogs, fed by the stats poll ----
let lastFrames = -1
let lastChange = 0
// E11: frames stand still this long while the game should run → the core stopped answering. The
// core's own limit (Rust's `CoreProfile::stall_ms`, `GameInfo.stallMs`): a core that compiles
// shaders on its emulation thread is slow, not stopped. No game open, never a hang.
let stallMs = Number.POSITIVE_INFINITY
let slowSince: number | null = null
/** Since when the game is back at speed while E12 shows. */
let fastSince: number | null = null
/** E12 shows (`flow.slow`): the next change to report is the recovery. */
let slowNow = false

/** A game started (`stallMs`: how long its core's frames may stand still): watchdogs from zero,
 * the hint the first few times. */
export function gameStarted(stall: number) {
  stallMs = stall
  lastFrames = -1
  lastChange = Date.now()
  slowSince = null
  fastSince = null
  slowNow = false
  flow.crashed = null
  flow.slow = null
  let shown = 0
  try {
    shown = Number(localStorage.getItem(HINT_KEY) ?? '0') || 0
    localStorage.setItem(HINT_KEY, String(shown + 1))
  } catch {
    // Storage unavailable: show the hint, it is only a convenience.
  }
  flow.hint = shown < HINT_GAMES
  if (flow.hint) window.setTimeout(() => (flow.hint = false), 4000)
}

/**
 * One stats sample while a game is open. `running` = the game should advance (not paused,
 * no menu, no dialog). Rust's own `paused` counts too: every source of pause sets it (a toolbar
 * panel, the background, the quick menu), so a pause the interface does not list here is still
 * no hang. Says when the core looks stuck (E11), when it starts running slow (E12) and when it
 * is back at speed after that, each over `SLOW_MS`.
 */
export function sample(
  s: Stats,
  running: boolean,
  now = Date.now(),
): 'hang' | 'slow' | 'recovered' | null {
  if (!running || !s.running || s.paused) {
    lastChange = now
    slowSince = null
    fastSince = null
    lastFrames = s.frames
    return null
  }
  if (s.frames !== lastFrames) {
    lastFrames = s.frames
    lastChange = now
  } else if (now - lastChange >= stallMs) {
    return 'hang'
  }
  const atNormalSpeed = s.speed?.kind === 'factor' && s.speed.value === 1
  if (atNormalSpeed && s.targetFps > 0 && s.emuFps > 0 && s.emuFps < s.targetFps * 0.9) {
    fastSince = null
    slowSince ??= now
    if (!slowNow && now - slowSince >= SLOW_MS) {
      slowNow = true
      return 'slow'
    }
  } else {
    slowSince = null
    if (slowNow) {
      fastSince ??= now
      if (now - fastSince >= SLOW_MS) {
        slowNow = false
        fastSince = null
        return 'recovered'
      }
    }
  }
  return null
}
