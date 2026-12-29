// A Switch's row takes the width it is given, the words pushed to the left and the switch to the
// right, 24 apart (Kit «Switch» preview). On the phone and in TV the choice row's own gap
// (`--d-gap`) stays, as it rendered before the Kit's names (#457: its `touch:` / `tv:` gap beat
// this one); whether the Kit wants 24 there too is an open question on the card.
export const SWITCH_ROW =
  'w-auto max-w-none justify-between gap-6 touch:gap-(--d-gap) tv:gap-(--d-gap)'

// The track (bundle.css `.ed-switch`): 32 × 18 · 44 × 24 · 60 × 32, a pill; off `tonal-hover` with
// the `outline` edge (the strong one in TV), on the accent's edge and fill (Ridisegno 2 · 03, DS.md «Lo
// scelto usa l'accento»), `accent-text` edge in Chiaro; the colours change in `--dur-1`, `ease-standard`.
export const SWITCH_TRACK =
  'box-border flex h-(--d-sw-h) w-(--d-sw-w) flex-none cursor-pointer items-center rounded-full border-(length:--d-box-border) border-solid border-outline bg-tonal-hover choice-on:border-accent choice-on:bg-accent light:choice-on:border-accent-text motion-ok:transition-colors motion-ok:duration-(--dur-1) motion-ok:ease-standard'

// The knob, the track's height less 6, 2 in from the end, `on-accent` when on; it slides in `duration-fast`.
export const SWITCH_KNOB =
  'ml-0.5 size-(--d-sw-knob) rounded-full bg-ink-muted choice-on:translate-x-(--d-sw-travel) choice-on:bg-on-accent motion-ok:transition-knob'

// The words take the row's free width, pushing the switch to its end.
export const SWITCH_TEXT = 'flex-1'

// Ridisegno 07: the switch alone in a row that is its label (`labelledby`): just the track, its
// native input under it for nav.ts's steps.
export const SWITCH_BARE = 'relative flex flex-none items-center'
