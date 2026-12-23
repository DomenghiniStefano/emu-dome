// Kit «CommandPalette» (`.ed-palette*`, bundle.css 1190-1220, 1600, 1926-1929; DS v2, v2.2).

// The veil over the page, holding the panel at the top in the middle (TV: the panel and, at the
// bottom, the keys' bar above the veil); the phone's palette takes the whole screen.
export const PALETTE_OVERLAY =
  'fixed inset-0 z-dialog flex flex-col items-center bg-scrim px-layout-margin pt-palette-top backdrop-blur-dim touch:p-0 tv:pt-layout-margin-y-tv'

// The dialog: the panel and, in TV, the keys' bar under it (at the bottom of the screen).
export const PALETTE_FRAME = 'flex min-h-0 w-full flex-1 flex-col items-center touch:h-full'

// The panel: 512 · whole · 896 (`--d-palette-w`), at most 560 tall (TV 720), opaque
// `surface-high` (v2), radius 16, the dialog's shadow; on the phone the whole screen on
// `surface-sheet`, square, no shadow.
export const PALETTE =
  'flex max-h-palette-max w-(--d-palette-w) max-w-full flex-col overflow-hidden rounded-lg bg-surface-high font-sans text-ink shadow-dialog tv:max-h-palette-max-tv touch:h-full touch:max-h-none touch:rounded-none touch:bg-surface-sheet touch:shadow-none'

// The field's row: on the desktop and in TV the field alone, its own edge the line under it; on
// the phone the system's bar above, «Chiudi la ricerca» before the field, 4 at each side and a
// line under the row (bundle.css 1219).
export const PALETTE_TOP =
  'flex flex-none items-center gap-1 touch:border-b touch:border-outline-variant touch:pt-safe-top-touch touch:px-1'

// The results: they scroll; 8 in (TV 12), 2 between rows.
export const PALETTE_RESULTS =
  'flex min-h-0 flex-1 flex-col gap-(--d-palette-row-gap) overflow-auto p-(--d-palette-pad) empty:hidden'
// A group's label sits 8 under the group before it, the first one 4 under the results' edge
// (bundle.css 1196-1197): the label always 4 above, every group but the first 4 more on top, so
// no element carries two values for one property.
export const PALETTE_GROUP =
  'flex flex-col gap-(--d-palette-row-gap) not-first:pt-(--d-palette-group-pt)'
// A group's label (`ed-group-label`), 8 in (TV 16).
export const PALETTE_GROUP_LABEL =
  'mx-0 mb-0 mt-(--d-palette-label-mt) px-(--d-palette-in) text-(length:--d-overline-fs) leading-(--d-overline-lh) font-medium text-ink-muted'
// The found part: bold, no colour of its own.
export const PALETTE_MARK = 'bg-transparent font-semibold text-ink'

// No results: what can be searched. Ridisegno 27 (frame r13-x02): «Nessun risultato per «…»» is
// its own line in `ink`, the hint under it.
export const PALETTE_EMPTY =
  'm-0 px-(--d-palette-empty-x) py-(--d-palette-empty-y) text-center text-(length:--d-body-fs) leading-(--d-body-lh) text-balance text-ink-muted'
export const PALETTE_EMPTY_QUERY = 'block font-medium text-ink'

// The keys at the bottom, desktop only (a line above, on the right).
export const PALETTE_HINTS =
  'flex-none justify-end border-t border-outline-variant px-4 py-2 touch:hidden tv:hidden'
// TV: the keys' bar at the bottom of the screen, above the veil.
export const PALETTE_TV_HINTS = 'mt-auto mb-layout-margin-y-tv hidden self-stretch tv:flex'

// The dialog's title and the count, for the screen reader only.
export const PALETTE_SR = 'sr-only'
