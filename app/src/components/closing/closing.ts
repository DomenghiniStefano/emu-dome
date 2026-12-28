// What the close flow shows (Trello #86), from the last `emu://closing` event. The flow itself
// lives in Rust (`emudome_core::close_flow`); this only maps its progress to a view. G14's scene
// (GameFlowOverlays) draws the steps, for the app's close too.
import type { ClosingProgress, ErrorCode } from '@/emu'

/** The question asked when saving does not end well. */
export type ClosingAsk =
  /** Saving takes longer than usual: «Wait» or «Close anyway». */
  | { kind: 'timeout' }
  /** A save could not be written (`error`): «Close anyway». */
  | { kind: 'failed'; error: ErrorCode | null }

/** What is on screen while a game closes, besides G14. */
export interface ClosingView {
  /** The app is quitting (the window's X, a quit) and has not closed yet: the shield takes the
   * clicks. A game closing to the library is G14's alone. */
  quitting: boolean
  ask: ClosingAsk | null
  /** The answer sent to the question and not answered yet (set by useClosing): its button turns. */
  answering?: 'wait' | 'closeAnyway' | null
}

const NOTHING: ClosingView = { quitting: false, ask: null }

export function closingView(progress: ClosingProgress | null): ClosingView {
  if (!progress || progress.phase === 'closed') return NOTHING
  const quitting = progress.purpose === 'quit'
  switch (progress.phase) {
    case 'saving':
    case 'saved':
      return { quitting, ask: null }
    case 'timeout':
      return { quitting, ask: { kind: 'timeout' } }
    case 'failed':
      return { quitting, ask: { kind: 'failed', error: progress.error } }
  }
}
