// Checkbox's box (bundle.css `.ed-check`): the small radius, its mark centred; the fill changes in
// `duration-fast` where movement is allowed; the tick and the dash `on-accent` on the accent.
export const CHECK_BOX =
  'grid place-items-center rounded-xs text-on-accent motion-ok:transition-colors motion-ok:duration-fast motion-ok:ease-out'

// CheckboxGroup: a column with no gap, the rows touching as RadioGroup's (RADIO_GROUP).
export const CHECK_GROUP = 'flex flex-col'

// Ridisegno 26: CheckboxMark's fill when chosen, from its own `data-state` (Checkbox's comes from
// its row's, `choice-on:`): the accent, as CHOICE_ON (Ridisegno 2 · 03), `accent-text` edge in Chiaro.
export const CHECK_MARK_ON =
  'data-[state=mixed]:border-accent data-[state=mixed]:bg-accent data-[state=on]:border-accent data-[state=on]:bg-accent light:data-[state=mixed]:border-accent-text light:data-[state=on]:border-accent-text'

// The tick and the dash, 12 · 16 · 20 with a stroke of 3: the one exception to the icons' stroke,
// since at these sizes a thin one disappears.
export const CHECK_GLYPH = 'size-(--d-glyph) flex-none stroke-3'
