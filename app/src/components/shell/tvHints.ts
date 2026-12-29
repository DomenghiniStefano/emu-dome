// The TV keys' bar hints (Kit «ButtonBar», at most five: Confirm, the screen's actions, Back, then
// the navigation): what the controller's buttons do in each place. L / R are not named: the
// Navigation's tabs carry them at their sides. Pure: the bar draws each action's glyph (TvGlyph)
// and turns the key into text.
import type { LibraryAt } from '@/components/library/tv/tvLibraryAt'
import type { SettingsKeys } from '@/components/settings/tvSettingsKeys'
import type { MessageKey } from '@/i18n/typed'
import type { TvAsk } from '@/lib/uiMode'
import type { PadAction } from '@/lib/padGlyphs'
import { sectionOf, type Place } from './sections'

export interface TvHint {
  /** The buttons, drawn side by side (L2 R2). */
  actions: PadAction[]
  /** The message key of what they do. */
  label: MessageKey
}

const CHOOSE: TvHint = { actions: ['confirm'], label: 'tv.hint.choose' }
const OPEN: TvHint = { actions: ['confirm'], label: 'tv.hint.open' }
const BACK: TvHint = { actions: ['back'], label: 'tv.hint.back' }
const SEARCH: TvHint = { actions: ['search'], label: 'tv.hint.search' }
const DETAILS: TvHint = { actions: ['confirm'], label: 'tv.hint.details' }
const MORE: TvHint = { actions: ['start'], label: 'tv.hint.more' }
const GO_PAGE: TvHint = { actions: ['start'], label: 'tv.hint.goPage' }

/** The library's hints by where its focus is (r02 L01 `-t`: «A Riprendi · Y Cerca» on the head). */
const LIBRARY: Record<LibraryAt, TvHint[]> = {
  resume: [{ actions: ['confirm'], label: 'library.hero.resume' }, SEARCH],
  play: [{ actions: ['confirm'], label: 'library.hero.play' }, SEARCH],
  details: [DETAILS, SEARCH],
  cover: [DETAILS, { actions: ['more'], label: 'tv.hint.play' }, SEARCH],
  // No game yet (r02 L02 `-t`): «A Scegli · Y Cerca».
  empty: [CHOOSE, SEARCH],
  // The search's scene in an empty library: no button on screen.
  scanning: [SEARCH],
}

/**
 * The hints of `place`: the library's games, following the focus (`at`; no B: the Library is the
 * root); the settings (`keys`, settings/tvSettingsKeys.ts: in the categories A chooses, B goes to
 * the Library, Start goes into the category's page and Y searches, a11-003; on the page ◀ ▶ change a
 * value in place, X resets one where rows are shown, Start opens the page of a row that has one, the level keys where the scope bar has levels; «Spazio» only chooses and goes
 * back); a game's details («A Scegli · B Indietro»: no search there in any form, package DS.md §4,
 * which drops r03 L04's «Y Cerca»); or choosing elsewhere.
 */
export function tvHints(
  place: Place,
  showingDetails = false,
  at: LibraryAt = 'cover',
  keys: SettingsKeys = { inNav: false, change: true, reset: true, levels: true },
  onSlot = false,
  onCheat = false,
): TvHint[] {
  // A quick save's row in a game's details (a03-027): «A Apri · Start Altre azioni · B Indietro».
  if (showingDetails && onSlot) return [OPEN, MORE, BACK]
  // A cheat's switch in the «Trucchi» tab (a03-107).
  if (showingDetails && onCheat)
    return [{ actions: ['confirm'], label: 'tv.hint.toggle' }, MORE, BACK]
  if (place === 'library') return showingDetails ? [CHOOSE, BACK] : LIBRARY[at]
  // «Controller e tastiera» (`controls`) is a page of Settings: its keys are Settings' (a09-016).
  if (sectionOf(place) !== 'settings') return [CHOOSE, BACK]
  if (keys.inNav) return [CHOOSE, { actions: ['back'], label: 'tv.hint.library' }, GO_PAGE, SEARCH]
  const levels: TvHint = { actions: ['prevLevel', 'nextLevel'], label: 'tv.hint.levels' }
  // On the scope bar's console (r11 «Livelli delle impostazioni» -t): «A Cambia console · B
  // Indietro · L2 R2 Livello».
  if (keys.atConsole) return [{ actions: ['confirm'], label: 'tv.hint.console' }, BACK, levels]
  // On a button's row of C02 (a09-016): «A Cambia pulsante · X Ripristina · B Indietro · L2 R2».
  if (keys.atBind) {
    const bind: TvHint = { actions: ['confirm'], label: 'tv.hint.bind' }
    const reset: TvHint = { actions: ['more'], label: 'settingsUi.reset' }
    const out = keys.atBind.changed ? [bind, reset, BACK] : [bind, BACK]
    return keys.levels ? [...out, levels] : out
  }
  // The frames' order (Kit ButtonBar: Confirm, actions, Back, then the navigation): «B Indietro ·
  // ◀▶ Cambia · L2 R2 Livello»; A and X are kept behaviours the frames do not draw.
  const out: TvHint[] = [keys.allSaves ? OPEN : CHOOSE]
  if (keys.reset) out.push({ actions: ['more'], label: 'settingsUi.reset' })
  if (keys.allSaves) out.push(SEARCH)
  if (keys.go) out.push(GO_PAGE)
  out.push(BACK)
  if (keys.change) out.push({ actions: ['left', 'right'], label: 'tv.hint.change' })
  if (keys.levels) out.push(levels)
  return out
}

/** The TV question open over the shell (r14 «Tornare alla modalità desktop?»): A chooses, B keeps
 * things as they are. */
export function tvAskHints(ask: TvAsk): TvHint[] {
  return [CHOOSE, { actions: ['back'], label: `tv.ask.${ask}.other` }]
}
