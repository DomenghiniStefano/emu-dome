// DateTimeField's parts (bundle.css `.ed-datetime`): the field as wide as its contents, 2 apart,
// tabular figures, a text cursor; while it is being edited the `ink-muted` edge (its part has the
// ring, the field none); unavailable at `opacity-disabled`.
export const DATE_FIELD =
  'w-max cursor-text gap-0.5 tabular-nums data-editing:border-ink-muted touch:gap-0.5 tv:gap-0.5 aria-disabled:cursor-not-allowed aria-disabled:opacity-disabled'

// A part (day, month, hour…): 4 each side, the small radius; the part the caret is in is the focus,
// drawn inside it (`part-cursor`), so the field has no second ring.
export const DATE_PART = 'rounded-xs px-1 outline-none focus:part-cursor'

// The `/` and `:` between parts.
export const DATE_SEP = 'text-ink-muted'

// Between the date and the time: the density's gap.
export const DATE_GAP = 'w-1.5 touch:w-2 tv:w-3'

// The calendar-clock icon, 4 more before the first part.
export const DATE_ICON = 'mr-1'

// Reka's field root draws no box of its own: its parts sit in the field's row.
export const DATE_ROOT = 'contents'
