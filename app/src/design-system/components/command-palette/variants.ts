// Kit «CommandPalette» (`.ed-palette*`, bundle.css 1190-1220, 1600, 1926-1929; DS v2, v2.2).

// The veil over the page, holding the panel at the top in the middle (TV: the panel and, at the
// bottom, the keys' bar above the veil); the phone's palette takes the whole screen.
export const PALETTE_OVERLAY =
  'fixed inset-0 z-dialog flex flex-col items-center bg-scrim px-layout-margin pt-palette-top backdrop-blur-dim touch:p-0 tv:pt-layout-margin-y-tv'

// The dialog: the panel and, in TV, the keys' bar under it (at the bottom of the screen).
export const PALETTE_FRAME = 'flex min-h-0 w-full flex-1 flex-col items-center touch:h-full'

// The panel: 512 · whole · 896 (`--d-palette-w`), at most 560 tall (TV 720), opaque
// `surface-high` (v2), radius 16, the dialog's shadow; on the phone the whole screen on
// `surface-sheet`, square, no shadow. Ridisegno 2 · 02 (bundle.css 2232, DS.md §4 «CommandPalette e
// ricerca»): the phone's search is a page, on the page's background.
export const PALETTE =
  'flex max-h-palette-max w-(--d-palette-w) max-w-full flex-col overflow-hidden rounded-lg bg-surface-high font-sans text-ink shadow-dialog tv:max-h-palette-max-tv touch:h-full touch:max-h-none touch:rounded-none touch:bg-bg touch:shadow-none'

// The field's row: on the desktop and in TV the field alone, its own edge the line under it.
// Ridisegno 2 · 02 (bundle.css 2045-2053): on the phone 8 under the system's bar, 12 · 16 · 8 · 12
// in, «Chiudi la ricerca» (the tonal way back, 44) 12 before the field, no line under the row.
export const PALETTE_TOP =
  'flex flex-none items-center gap-1 touch:gap-3 touch:pt-(--d-palette-top-pt) touch:pr-4 touch:pb-2 touch:pl-3'
// Ridisegno 2 · 02: the phone's field (bundle.css 2048-2056), a pill 48 tall on `tonal`, 16 in, 12
// between the lens (20, `palette-field`) and the words, the words 16/24. Over the Input's palette
// form (R2-03 brings `ed-input--search`; until then the current Input, restyled here).
export const PALETTE_FIELD =
  'palette-field touch:h-(--d-ctl) touch:gap-3 touch:rounded-full touch:px-4 touch:text-(length:--d-body-fs) touch:leading-(--d-body-lh)'

// The results: they scroll; 8 in (TV 12), 2 between rows. Ridisegno 2 · 02: on the phone edge to
// edge, 24 at the end, no gap (`results-touch` draws the groups and rows, `ed-results`).
export const PALETTE_RESULTS =
  'flex min-h-0 flex-1 flex-col gap-(--d-palette-row-gap) overflow-auto p-(--d-palette-pad) empty:hidden results-touch touch:gap-0 touch:p-0 touch:pb-6'
// A group's label sits 8 under the group before it, the first one 4 under the results' edge
// (bundle.css 1196-1197): the label always 4 above, every group but the first 4 more on top, so
// no element carries two values for one property. The phone: no gap, the label's margin only.
export const PALETTE_GROUP =
  'flex flex-col gap-(--d-palette-row-gap) not-first:pt-(--d-palette-group-pt) touch:gap-0 touch:not-first:pt-0'
// A group's label (`ed-group-label`), 8 in (TV 16).
export const PALETTE_GROUP_LABEL =
  'mx-0 mb-0 mt-(--d-palette-label-mt) px-(--d-palette-in) text-(length:--d-overline-fs) leading-(--d-overline-lh) font-medium text-ink-muted'
// The found part: bold, no colour of its own.
export const PALETTE_MARK = 'bg-transparent font-semibold text-ink'

// No results: what can be searched. Ridisegno 27 (frame r13-x02): «Nessun risultato per «…»» is
// its own line in `ink`, the hint under it. Ridisegno 2 · 02 (DS.md §4, bundle.css 2277-2281,
// 3597): the compact empty state (`ed-empty--compact`): from the top, 48 · 16 · 24 in, 8 between
// the illustration (the `empty` slot, R2-04's Domì), the title 18/24 600 (TV the heading) and the
// text 14/20 `ink-muted` (TV the body).
export const PALETTE_EMPTY =
  'm-0 flex flex-col items-center justify-start gap-2 px-4 pt-12 pb-6 text-center text-balance'
export const PALETTE_EMPTY_TITLE =
  'm-0 text-(length:--text-heading) leading-(--text-heading--line-height) font-semibold text-ink tv:text-(length:--d-heading-fs) tv:leading-(--d-heading-lh)'
export const PALETTE_EMPTY_TEXT =
  'm-0 max-w-text-short text-(length:--text-body) leading-(--text-body--line-height) text-ink-muted tv:text-(length:--d-body-fs) tv:leading-(--d-body-lh)'
export const PALETTE_EMPTY_ILLO = 'mb-1'

// The keys at the bottom, desktop only (a line above, on the right).
export const PALETTE_HINTS =
  'flex-none justify-end border-t border-outline-variant px-4 py-2 touch:hidden tv:hidden'
// TV: the keys' bar at the bottom of the screen, above the veil.
export const PALETTE_TV_HINTS = 'mt-auto mb-layout-margin-y-tv hidden self-stretch tv:flex'

// The dialog's title and the count, for the screen reader only.
export const PALETTE_SR = 'sr-only'

// Ridisegno 2 · 14 (ANIMAZIONI.md «Apertura della ricerca», DS.md §4 «CommandPalette e ricerca»):
// the opening. The phone: the field rises (`ed-enter-search`, from `--search-from-y`'s fallback),
// the way back enters from the left after 60, the result groups rise 24 apart after 80 (the
// literal `ed-stagger` the results' utility pairs with); the desktop and TV: the results fade in
// rising 8 in 200. The empty state is the compact EmptyState's (`ed-empty--compact`, which sizes
// its illustration).
export const PALETTE_ENTER_FIELD = 'touch:ed-enter-search'
export const PALETTE_ENTER_BACK = 'ed-enter-search__back'
export const PALETTE_ENTER_RESULTS = 'ed-enter-search__results'
export const PALETTE_ENTER_STAGGER = 'ed-stagger'
export const PALETTE_EMPTY_COMPACT = 'ed-empty ed-empty--compact'
