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
