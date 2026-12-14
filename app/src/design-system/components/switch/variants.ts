// A Switch's row takes the width it is given, the words pushed to the left and the switch to the
// right, 24 apart (Kit «Switch» preview).
export const SWITCH_ROW = 'w-auto max-w-none justify-between gap-6'

// The track (bundle.css `.ed-switch`): 32 × 18 · 44 × 24 · 60 × 32, a pill; off `tonal-hover` with
// the `outline` edge (the strong one in TV), on `surface-inverse` edge and fill.
export const SWITCH_TRACK =
  'box-border flex h-switch-h w-switch-w flex-none cursor-pointer items-center rounded-full border border-solid border-outline bg-tonal-hover choice-on:border-surface-inverse choice-on:bg-surface-inverse motion-ok:transition-colors motion-ok:duration-fast motion-ok:ease-out touch:h-switch-h-touch touch:w-switch-w-touch tv:h-switch-h-tv tv:w-switch-w-tv tv:border-strong'

// The knob, the track's height less 6, 2 in from the end; it slides in `duration-fast`.
export const SWITCH_KNOB =
  'ml-0.5 size-switch-knob rounded-full bg-ink-muted choice-on:translate-x-switch-travel choice-on:bg-ink-inverse motion-ok:transition-knob touch:size-switch-knob-touch touch:choice-on:translate-x-switch-travel-touch tv:size-switch-knob-tv tv:choice-on:translate-x-switch-travel-tv'

// The words take the row's free width, pushing the switch to its end.
export const SWITCH_TEXT = 'flex-1'
