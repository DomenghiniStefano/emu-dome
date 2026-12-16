// The TV keys' bar hints (Kit «ButtonBar», at most five: Confirm, the screen's actions, Back, then
// the navigation): what the controller's buttons do in each place. L / R are not named: the
// Navigation's tabs carry them at their sides. Pure: the bar draws each action's glyph (TvGlyph)
// and turns the key into text.
import type { MessageKey } from '@/i18n/typed'
import type { TvAsk } from '@/lib/uiMode'
import type { PadAction } from '@/lib/padGlyphs'
import type { Place } from './sections'

export interface TvHint {
  /** The buttons, drawn side by side (L1 R1). */
  actions: PadAction[]
  /** The message key of what they do. */
  label: MessageKey
}

const CHOOSE: TvHint = { actions: ['confirm'], label: 'tv.hint.choose' }
const BACK: TvHint = { actions: ['back'], label: 'tv.hint.back' }

/**
 * The hints of `place`: the library's games (no B: the Library is the root); the settings' rows
 * (◀ ▶ change a value in place, X resets one changed at this level, L1 R1 change the level:
 * settings/tv/); or choosing elsewhere (a game's details too).
 */
export function tvHints(place: Place, showingDetails = false): TvHint[] {
  if (place === 'library' && !showingDetails)
    return [
      { actions: ['confirm'], label: 'tv.hint.play' },
      { actions: ['more'], label: 'tv.hint.details' },
      { actions: ['search'], label: 'tv.hint.search' },
    ]
  if (place === 'settings')
    return [
      CHOOSE,
      { actions: ['left', 'right'], label: 'tv.hint.change' },
      { actions: ['more'], label: 'settingsUi.reset' },
      BACK,
      { actions: ['prev', 'next'], label: 'tv.hint.levels' },
    ]
  return [CHOOSE, BACK]
}

/** The TV question open over the shell (r14 «Tornare alla modalità desktop?»): A chooses, B keeps
 * things as they are. */
export function tvAskHints(ask: TvAsk): TvHint[] {
  return [CHOOSE, { actions: ['back'], label: `tv.ask.${ask}.other` }]
}
