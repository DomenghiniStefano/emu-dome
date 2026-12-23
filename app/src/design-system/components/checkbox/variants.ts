// Checkbox's box (bundle.css `.ed-check`): the small radius, its mark centred; the fill changes in
// `duration-fast` where movement is allowed.
export const CHECK_BOX =
  'grid place-items-center rounded-xs text-ink-inverse motion-ok:transition-colors motion-ok:duration-fast motion-ok:ease-out'

// CheckboxGroup: a column with no gap, the rows touching as RadioGroup's (RADIO_GROUP).
export const CHECK_GROUP = 'flex flex-col'

// Ridisegno 26: CheckboxMark's fill when chosen, from its own `data-state` (Checkbox's comes from
// its row's, `choice-on:`): `surface-inverse`, as CHOICE_ON.
export const CHECK_MARK_ON =
  'data-[state=mixed]:border-surface-inverse data-[state=mixed]:bg-surface-inverse data-[state=on]:border-surface-inverse data-[state=on]:bg-surface-inverse'

// The tick and the dash, 12 · 16 · 20 with a stroke of 3: the one exception to the icons' stroke,
// since at these sizes a thin one disappears.
export const CHECK_GLYPH = 'size-(--d-glyph) flex-none stroke-3'
