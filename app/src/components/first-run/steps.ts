// The first run's flow (SCHERMATE.md «01 · Primo avvio», riferimento/ds/Onboarding.md): the
// presentation (welcome, then three scenes), the setup (folders, controller, saves), «Tutto pronto».
// Pure: which step follows, its progress mark, its scene and its foot. useFirstRunSteps holds the
// state.
import { SetupScene, ShowScene } from '@/design-system/components/onboarding'
import type { OnbScene } from '@/design-system/components/onboarding'

export const Step = {
  Welcome: 'welcome',
  Find: 'find',
  Resume: 'resume',
  Play: 'play',
  Folders: 'folders',
  Controller: 'controller',
  Saves: 'saves',
  Ready: 'ready',
} as const
export type Step = (typeof Step)[keyof typeof Step]

const ORDER: readonly Step[] = Object.values(Step)
const SHOW = [Step.Welcome, Step.Find, Step.Resume, Step.Play] as const
/** A step of the presentation. */
export type ShowStep = (typeof SHOW)[number]

export const isShowStep = (s: Step): s is ShowStep => (SHOW as readonly Step[]).includes(s)

/** «Salta la presentazione» is on the welcome and the presentation's 2 and 3 (not on «In gioco»,
 * whose «Continua» already leads to the setup). */
export const canSkipShow = (s: Step): boolean => isShowStep(s) && s !== Step.Play

/** The saves import matches saves to library games: with none there is nothing to match, and the
 * controller step leads straight to «Tutto pronto» (a01-130 → a01-152). */
const shown = (s: Step, hasGames: boolean) => s !== Step.Saves || hasGames

/** The step after `s`; null past «Tutto pronto» (the first run is over). */
export function nextStep(s: Step, hasGames: boolean): Step | null {
  return ORDER.slice(ORDER.indexOf(s) + 1).find(n => shown(n, hasGames)) ?? null
}

/** The step before `s`; null on the welcome. */
export function prevStep(s: Step, hasGames: boolean): Step | null {
  return (
    ORDER.slice(0, ORDER.indexOf(s))
      .reverse()
      .find(n => shown(n, hasGames)) ?? null
  )
}

/** The progress mark lit: the presentation's dot (1–4 of 4), the setup's segment (1–3 of 3;
 * «Tutto pronto» 4, every segment done). */
export function stepNumber(s: Step): number {
  return isShowStep(s) ? SHOW.indexOf(s) + 1 : ORDER.indexOf(s) - SHOW.length + 1
}

/** A step of the setup (folders, controller, saves, «Tutto pronto»). */
export type SetupStep = Exclude<Step, ShowStep>
/** A setup step's head: «Passo N di 3» (with «Facoltativo» on the saves; none on «Tutto pronto»). */
export function setupConsole(s: SetupStep): { n: number; optional: boolean } | null {
  return s === Step.Ready ? null : { n: stepNumber(s), optional: s === Step.Saves }
}

/** Step 1's state, from the library: no folder yet, the search running, games found, or folders
 * with no game in them. */
export type FoldersState = 'empty' | 'search' | 'found' | 'none'
export function foldersState(lib: {
  scanning: boolean
  folders: readonly unknown[]
  games: readonly unknown[]
}): FoldersState {
  if (lib.scanning) return 'search'
  if (lib.games.length > 0) return 'found'
  return lib.folders.length > 0 ? 'none' : 'empty'
}

/** What the steps' scenes follow: step 1's state, a controller connected and a press tried on it,
 * saves imported, games in the library. */
export interface StepContext {
  folders: FoldersState
  pad: boolean
  tried: boolean
  imported: boolean
  games: boolean
}

/** The scene each step shows in its state. */
export function stepScene(s: Step, c: StepContext): OnbScene {
  switch (s) {
    case Step.Welcome:
      return ShowScene.Welcome
    case Step.Find:
      return ShowScene.Find
    case Step.Resume:
      return ShowScene.Resume
    case Step.Play:
      return ShowScene.Play
    case Step.Folders:
      return c.folders
    case Step.Controller:
      if (!c.pad) return SetupScene.PadWaiting
      return c.tried ? SetupScene.PadTest : SetupScene.PadConnected
    case Step.Saves:
      return c.imported ? SetupScene.SavesImported : SetupScene.Saves
    case Step.Ready:
      return c.games ? SetupScene.Ready : SetupScene.ReadyNoGames
  }
}

/** A foot action: go on, skip the step (the same move, said as a skip), skip the presentation,
 * choose a folder (another one when the first had no games), finish. */
export type FootAction = 'next' | 'skip' | 'skipShow' | 'pick' | 'pickOther' | 'finish'

/** The foot: the one High, and the Low beside it where the package draws one. */
export function footActions(s: Step, c: StepContext): { main: FootAction; low?: FootAction } {
  if (canSkipShow(s)) return { main: 'next', low: 'skipShow' }
  if (s === Step.Folders && c.folders === 'empty') return { main: 'pick', low: 'skip' }
  if (s === Step.Folders && c.folders === 'none') return { main: 'pickOther', low: 'skip' }
  if (s === Step.Controller && c.pad) return { main: 'next', low: 'skip' }
  if (s === Step.Ready) return { main: 'finish' }
  return { main: 'next' }
}
