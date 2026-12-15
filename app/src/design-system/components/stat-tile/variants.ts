// Kit «StatTile» (DS v2.1): a number read at a glance with its label. It stands out by tone, no
// line: on the page `surface` with the card's radius (16 · 20 · 28); inside a card, a Dialog, a
// Banner or a list, the tonal veil with the field's radius (12 · 16 · 20).
export const STAT_TILE =
  'flex min-w-0 flex-col gap-1 rounded-lg bg-surface p-4 font-sans touch:rounded-xl tv:rounded-2xl tv:p-8 [:is([data-slot=ed-card],[data-slot=ed-dialog],[data-slot=ed-banner],[data-slot=ed-list])_&]:rounded-md [:is([data-slot=ed-card],[data-slot=ed-dialog],[data-slot=ed-banner],[data-slot=ed-list])_&]:bg-tonal touch:[:is([data-slot=ed-card],[data-slot=ed-dialog],[data-slot=ed-banner],[data-slot=ed-list])_&]:rounded-lg tv:[:is([data-slot=ed-card],[data-slot=ed-dialog],[data-slot=ed-banner],[data-slot=ed-list])_&]:rounded-xl'
export const STAT_VALUE = 'text-stat tabular-nums text-ink touch:text-stat-touch tv:text-stat-tv'
/** A value not known: «—» in `ink-muted`, never «0». */
export const STAT_VALUE_UNKNOWN = 'text-ink-muted'
export const STAT_LABEL =
  'truncate text-caption font-normal text-ink-muted touch:text-caption-touch tv:text-caption-tv'

// The grid (`ed-stats`): fills itself with tiles of at least 160 on the desktop, two columns on the
// phone, at least 280 in TV.
export const STAT_TILES =
  'grid grid-cols-stats gap-layout-gutter touch:grid-cols-2 touch:gap-layout-gutter-touch tv:grid-cols-stats-tv tv:gap-layout-gutter-tv'
