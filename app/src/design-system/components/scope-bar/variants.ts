// ScopeBarLevels (SUPERSEDED, Ridisegno 2 · 03; the package's ScopeBar's constants are at the end):
// Kit «ScopeBar» (DS v2.1): the level at the top of the Settings («Stai cambiando le impostazioni
// di» Tutti i giochi, a console, a game), with the look of the Segmented in every density: a pill
// track on the container (`surface`, not the row's veil, so it is not mistaken for a value's
// Segmented), pill levels, the chosen one `selected` with the tick before its name; the note under
// it. In TV it stays at the top while the rows scroll.
export const SCOPE =
  'flex flex-col gap-2 font-sans text-ink tv:sticky tv:top-0 tv:z-sticky tv:bg-bg tv:py-2'

// The label and the «Solo le modificate» filter on one line; on the phone they come apart: the
// label above the levels, the filter at the bottom with its switch at the right edge.
// Ridisegno 25f: room on the right for the filter's focus ring, which a page column with no
// scrollbar would cut at its edge.
export const SCOPE_TOP = 'flex items-center justify-between gap-4 pr-(--d-ring-room) touch:contents'
export const SCOPE_LABEL =
  'm-0 text-(length:--d-label-fs) leading-(--d-label-lh) font-medium touch:-order-1 touch:text-(length:--d-caption-fs) touch:leading-(--d-caption-lh) touch:font-normal touch:text-ink-muted'
export const SCOPE_FILTER =
  'relative flex cursor-pointer items-center gap-2 rounded-sm text-(length:--d-label-fs) leading-(--d-caption-lh) text-ink-muted has-nav-focus:outline-solid has-nav-focus:outline-(length:--d-ring) has-nav-focus:outline-offset-(--d-ring-off) has-nav-focus:outline-focus-ring touch:order-1 touch:justify-between touch:leading-(--d-label-lh) touch:text-ink'

// The track: the levels side by side, sharing the width.
export const SCOPE_OPTS =
  'grid auto-cols-(--d-scope-cols) grid-flow-col gap-1 rounded-full bg-surface p-1 touch:gap-0.5 tv:p-1.5'
// A level: a pill, its name and its line centred; chosen, `selected`; under the pointer, the hover
// veil. On the phone a Segmented's option: at least 40 tall, the name alone, `ink-muted` until
// chosen. The ring on the whole level (inside it on the phone).
export const SCOPE_OPT =
  'relative box-border flex min-w-0 flex-col gap-0.5 rounded-full px-5 py-1.5 text-center has-checked:bg-selected has-checked:text-on-selected not-has-checked:pointer-hover:bg-state-hover has-nav-focus:outline-solid has-nav-focus:outline-(length:--d-ring) has-nav-focus:outline-offset-(--d-ring-off) has-nav-focus:outline-focus-ring touch:min-h-10 touch:items-center touch:justify-center touch:px-(--d-pad-x-sm) touch:py-0 touch:not-has-checked:text-ink-muted touch:has-nav-focus:-outline-offset-(--d-ring) tv:px-8 tv:py-2'
// The whole level chooses it: a label over it, holding the hidden radio.
export const SCOPE_HIT = 'absolute inset-0 cursor-pointer rounded-full'
export const SCOPE_RADIO = 'sr-only'
// The name: `label` at 500, cut with the ellipsis; the console's name is a Select in the line, the
// one part of the level that takes the press itself.
export const SCOPE_NAME =
  'pointer-events-none relative flex min-w-0 items-center justify-center gap-1 self-stretch text-(length:--d-label-fs) leading-(--d-label-lh) font-medium'
export const SCOPE_NAME_TEXT = 'truncate'
// Painted over the level's label by coming after it; at the name's weight.
export const SCOPE_SELECT = 'pointer-events-auto max-w-full font-medium'
// The chosen level's tick, as a Segmented's: `selected-mark`, a stroke of 3.
export const SCOPE_TICK = 'mr-0.5 size-(--d-icon) flex-none stroke-3 text-selected-mark'
// A level's whole name and its short one (the phone's «Tutti», «Gioco»).
export const SCOPE_LONG = 'truncate touch:hidden'
export const SCOPE_SHORT = 'hidden truncate touch:inline'
// The level's line: what it covers, cut with the ellipsis; not on the phone. 400 in TV too, as the
// note below: bundle.css 707 / 713 set no weight, neither is in the TV 500 list (1640).
export const SCOPE_HINT =
  'pointer-events-none relative self-stretch truncate text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted touch:hidden'

// The note under the levels: what changes at this level (`role="status"`); with no levels, the row
// that takes the bar's place, after the `info` icon.
export const SCOPE_NOTE =
  'm-0 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted'
export const SCOPE_NONE_NOTE =
  'm-0 flex items-start gap-2 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted'
export const SCOPE_NONE_ICON = 'icon mt-(--d-scope-icon-top) size-(--d-scope-icon) flex-none'

// Ridisegno 2 · 03: the package's ScopeBar (DS.md «ScopeBar», bundle.css `.ed-scope*` and its
// additions): «Valgono per» over a pill track of voices, `Tutti i giochi · <Console ⌄> · Un gioco ⌄`.
// In TV it stays at the top while the rows scroll.
export const BAR =
  // The page's background only once the rows run under it (`data-stuck`): at rest it would draw a
  // darker rectangle over the haze.
  'flex flex-col gap-2 py-(--d-scope-py) font-sans text-ink tv:sticky tv:top-0 tv:z-sticky tv:data-[stuck]:bg-bg'
// «Valgono per» and «Mostra solo le modificate» on one line; on the phone the label above the
// voices, the filter under them with its Switch at the right edge.
export const BAR_TOP = 'flex items-center justify-between gap-4 pr-(--d-ring-room) touch:contents'
export const BAR_LABEL =
  'm-0 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-medium text-ink-muted touch:-order-1 touch:font-normal'
// The filter: the label's size on the caption's line, `ink-muted`; its press area at least the
// target tall (`ed-hit`).
export const BAR_FILTER =
  'flex cursor-pointer items-center gap-2 rounded-sm text-(length:--d-label-fs) leading-(--d-caption-lh) text-ink-muted ed-hit has-nav-focus:outline-solid has-nav-focus:outline-(length:--d-ring) has-nav-focus:outline-offset-(--d-ring-off) has-nav-focus:outline-focus-ring touch:order-1 touch:justify-between touch:leading-(--d-label-lh) touch:text-ink'
// The track: 4 in and between (TV 6 in, the phone 2 between), `surface` (`tonal` in Chiaro).
export const BAR_OPTS =
  'grid auto-cols-(--d-scope-voice-cols) grid-flow-col gap-1 rounded-full bg-surface p-(--d-scope-track-pad) light:bg-tonal touch:gap-0.5'
// A voice: one surface, a pill 12 at the sides (TV 32), the name centred; chosen, `selected` (in
// Chiaro the white cursor with its shadow, `ink`); under a pointer the hover veil while not chosen;
// on the phone `ink-muted` until chosen. The ring on the whole voice (inside it on the phone).
export const BAR_OPT =
  'relative box-border flex min-h-(--d-scope-voice-min) min-w-0 flex-col justify-center rounded-full px-(--d-scope-opt-px) py-(--d-scope-opt-py) text-center has-checked:bg-selected has-checked:text-on-selected light:has-checked:bg-selected-cursor light:has-checked:text-ink light:has-checked:shadow-cursor not-has-checked:pointer-hover:bg-state-hover has-nav-focus:outline-solid has-nav-focus:outline-(length:--d-ring) has-nav-focus:outline-offset-(--d-ring-off) has-nav-focus:outline-focus-ring touch:items-center touch:not-has-checked:text-ink-muted touch:has-nav-focus:-outline-offset-(--d-ring) motion-ok:transition-choice'
export const BAR_HIT = 'absolute inset-0 cursor-pointer rounded-full'
// The name: `label` at 500, wrapping and balanced, never cut; the chosen voice's tick before it in
// `selected-mark` (`accent-text`).
export const BAR_NAME =
  'pointer-events-none relative flex min-w-0 items-center justify-center gap-1 self-stretch text-(length:--d-label-fs) leading-(--d-label-lh) font-medium'
export const BAR_NAME_TEXT = 'min-w-0 text-balance'
export const BAR_TICK = 'icon mr-0.5 size-(--d-icon) flex-none stroke-3 text-selected-mark'
// The last word and the ⌄ never part (`ed-scope__last`); the ⌄ 0.8 em, in the text's colour.
export const BAR_LAST = 'whitespace-nowrap'
export const BAR_CARET = 'icon ml-1 inline-block size-inline-chevron align-caret'
// With no voices (`ed-scope--none`): the note «Valgono per tutta l’app.» takes the line, the filter
// beside it (under it on the phone, 12 apart).
export const BAR_NONE = 'touch:gap-3 [&>[data-slot=ed-scope__top]]:items-center'
export const BAR_NONE_NOTE = 'min-w-0 flex-1'
// `ed-scope__pickhint`: «Premi di nuovo…», for the screen reader only.
export const BAR_PICKHINT = 'sr-only'
// The note under the voices; when empty out of sight but still in the accessibility tree (a
// `role="status"`, so its first message is announced).
export const BAR_NOTE =
  'm-0 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted empty:sr-only'
// The computer's and TV's picker (`ed-scope__menu`): under the voice, 8 below (TV 12), at least
// the voice wide, from its left edge (from its right edge on the last voice); the Select's list.
// A long list (every game of the library) scrolls inside it, no taller than a window's dialog:
// in TV the bar sticks at the top, and a taller list would run past the screen's bottom edge.
export const BAR_MENU =
  'absolute top-(--d-scope-menu-top) left-0 z-menu box-border flex max-h-(--d-dialog-basic-max-h) min-w-full flex-col overflow-y-auto overscroll-contain gap-0.5 rounded-lg border border-outline-variant p-1 text-left font-sans glass-list in-[[data-slot=ed-scope__opt]:last-child]:right-0 in-[[data-slot=ed-scope__opt]:last-child]:left-auto'
