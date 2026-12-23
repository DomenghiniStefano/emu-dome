// Kit «SaveConflict»: two versions of the same save, side by side, to choose which to keep. A
// conflict never has a picture (`ed-conflict--noshot`, the only form).

// Two columns 12 apart; on the phone one under the other (1118, 1124).
export const CONFLICT = 'grid grid-cols-2 gap-3 touch:grid-cols-1'

// A side: a choice card's tonal veil with the field's radius (1809), padding 8, 8 between its parts
// (1119); its «Tieni questa» at the bottom, as wide as the side in every density (1122, 1306).
export const CONFLICT_SIDE =
  'flex min-w-0 flex-col gap-2 rounded-(--d-r-field) bg-tonal p-2 font-sans text-ink'
export const CONFLICT_HEAD = 'flex flex-wrap items-center gap-2'
export const CONFLICT_NAME = 'm-0 text-(length:--d-heading-fs) leading-(--d-heading-lh) font-medium'
export const CONFLICT_KEEP = 'mt-auto'

// The facts on the same lines in both sides (`ed-facts`): labels 7.5em wide, caption, 4 · 24 apart
// (952, 1123); on the phone 0 · 12 (1128, 1129).
export const CONFLICT_FACTS =
  'm-0 grid grid-cols-conflict-facts gap-x-6 gap-y-1 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal touch:gap-x-3 touch:gap-y-0'
export const CONFLICT_FACT_LABEL = 'text-ink-muted'
export const CONFLICT_FACT_VALUE = 'm-0 text-ink wrap-anywhere'
