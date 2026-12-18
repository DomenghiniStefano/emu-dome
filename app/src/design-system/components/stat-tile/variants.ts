// Kit «StatTile» (DS v2.1): a number read at a glance with its label. It stands out by tone, no
// line: on the page `surface` with the card's radius (16 · 20 · 28); inside a card, a Dialog, a
// Banner or a list, the tonal veil with the field's radius (12 · 16 · 20).
export const STAT_TILE =
  'flex min-w-0 flex-col gap-1 rounded-(--d-r-card) bg-surface p-(--d-card-pad) font-sans [:is([data-slot=ed-card],[data-slot=ed-dialog],[data-slot=ed-banner],[data-slot=ed-list])_&]:rounded-(--d-r-field) [:is([data-slot=ed-card],[data-slot=ed-dialog],[data-slot=ed-banner],[data-slot=ed-list])_&]:bg-tonal'
export const STAT_VALUE =
  'text-(length:--d-stat-fs) leading-(--d-stat-lh) font-medium tracking-stat tabular-nums text-ink'
/** Ridisegno 26: the value alone in a paragraph (StatValue), no margin of its own. */
export const STAT_VALUE_ALONE = 'm-0'
/** A value not known: «—» in `ink-muted`, never «0». */
export const STAT_VALUE_UNKNOWN = 'text-ink-muted'
export const STAT_LABEL =
  'truncate text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted'

// The grid (`ed-stats`): fills itself with tiles of at least 160 on the desktop, two columns on the
// phone, at least 280 in TV.
export const STAT_TILES =
  'grid grid-cols-stats gap-layout-gutter touch:grid-cols-2 touch:gap-layout-gutter-touch tv:grid-cols-stats-tv tv:gap-layout-gutter-tv'
