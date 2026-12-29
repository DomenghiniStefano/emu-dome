// A Segmented (bundle.css `.ed-seg`): a pill track on `tonal`, 4 in, 2 between the options, as tall
// as a control; `block` takes the whole width (Ridisegno 2 · 03, DS.md «Segmented»: «a tutta
// larghezza»), the options sharing it equally, the words centred; an option whose words do not fit
// takes their width. `fit`, on the phone: each option its words' width and an equal part of the
// room left, so every option has the same space at its sides (frames a13-006 / a13-012 are drawn
// 393 wide, 16 at the sides; with the package's 16 three options with long words are wider than a
// 360 phone): 8 at least, as the package's block tabs (`.ed-seg--tabs.ed-seg--block > .ed-seg__opt`:
// `flex: 1 0 auto`, `spacing-2`).
export const SEGMENTED =
  'group/seg box-border inline-flex h-(--d-ctl) gap-0.5 rounded-full bg-tonal p-1 font-sans data-block:flex data-block:w-full'

// An option: a concentric pill, the label's text in `ink-muted` (`ink` under the pointer); chosen,
// the `selected` veil with its text and the tick before the words, in Chiaro a white cursor with a
// shadow (bundle.css 2411-2441). Pressed (not chosen): the hover veil, and `scale-press` in 100; the
// colours in `--dur-1` (`transition-choice`). Unavailable (`disabled`): `opacity-disabled`. The touch
// on `--d-target` at every density (`ed-hit`).
export const SEGMENTED_OPTION =
  'group/opt inline-flex h-full cursor-pointer items-center justify-center gap-(--d-gap) rounded-full border-0 bg-transparent px-(--d-pad-x-sm) text-center text-(length:--d-label-fs) leading-(--d-label-lh) font-medium whitespace-nowrap text-ink-muted ed-hit group-data-block/seg:flex-1 touch:group-data-fit/seg:flex-auto touch:group-data-fit/seg:px-2 motion-ok:transition-choice motion-ok:enabled:active:scale-(--scale-press) not-aria-checked:enabled:pointer-hover:text-ink not-aria-checked:enabled:active:bg-tonal-hover aria-checked:text-on-selected not-light:aria-checked:bg-selected light:aria-checked:bg-selected-cursor light:aria-checked:shadow-cursor disabled:cursor-not-allowed disabled:opacity-disabled'

// An option that is an icon alone (Lista · Griglia), named by its label (tooltip and name): as
// wide as the track is tall inside.
export const SEGMENTED_ICON_ONLY = 'w-(--d-seg-icon) px-0'

export const SEGMENTED_ICON = 'icon size-(--d-icon)'

// The chosen option's tick, in `selected-mark` (`accent-text`), a stroke of 3, 2 before the words.
export const SEGMENTED_TICK = 'mr-0.5 size-(--d-icon) flex-none stroke-3 text-selected-mark'

// Ridisegno 2 · 03 (`ed-seg__count`): a count after the words, weight 400, tabular figures,
// fainter (.72; .8 on the chosen option).
export const SEGMENTED_COUNT =
  'font-normal tabular-nums opacity-seg-count group-aria-checked/opt:opacity-seg-count-on'
