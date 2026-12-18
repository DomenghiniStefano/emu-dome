// What a setting's row says beside its name, shared by SettingRow and BindingRow (bundle.css
// `.ed-setting__head`, `__mark`, `__origin`): the name's line, «Modificato», the line under the
// name and the small Button in it («Ripristina», «Usa il valore di…»).

// The name's line: the name, «Modificato» and a Badge, wrapping; the Badge centred on the line.
export const SETTING_HEAD = 'flex flex-wrap items-baseline gap-x-2 gap-y-1'
export const SETTING_BADGE = 'self-center'
// «Modificato»: the accent's text after a dot, the one accent of the row.
export const SETTING_MARK =
  'inline-flex items-center gap-1.5 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-medium text-accent-text before:size-(--d-dot) before:rounded-full before:bg-current'
// The line under the name: where the value comes from, the lock and why, or the way back. 400 in
// TV too (bundle.css 660; not in 1640's TV list).
export const SETTING_ORIGIN =
  'flex flex-wrap items-center gap-1 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted'
// Its Button as small as the line, its words lined up with the name, at the label's weight
// (bundle.css 662 changes only the size).
export const SETTING_RESET =
  '-ml-1 h-auto px-1 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-medium'
