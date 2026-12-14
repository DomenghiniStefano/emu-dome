// Checkbox's box (bundle.css `.ed-check`): the small radius, its mark centred; the fill changes in
// `duration-fast` where movement is allowed.
export const CHECK_BOX =
  'grid place-items-center rounded-xs text-ink-inverse motion-ok:transition-colors motion-ok:duration-fast motion-ok:ease-out'

// The tick and the dash, 12 · 16 · 20 with a stroke of 3: the one exception to the icons' stroke,
// since at these sizes a thin one disappears.
export const CHECK_GLYPH =
  'size-choice-glyph flex-none stroke-3 touch:size-choice-glyph-touch tv:size-choice-glyph-tv'
