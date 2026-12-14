// A Segmented (bundle.css `.ed-seg`): a pill track on `tonal`, 4 in, 2 between the options, as tall
// as a control; `block` takes the whole width, the options sharing it (the phone, when the group is
// the only thing on its row).
export const SEGMENTED =
  'group/seg box-border inline-flex h-control gap-0.5 rounded-full bg-tonal p-1 font-sans touch:h-control-touch tv:h-control-tv data-block:flex data-block:w-full'

// An option: a concentric pill, the label's text in `ink-muted` (`ink` under the pointer); chosen,
// the `selected` fill with its text and the tick before the words. Pressed (not chosen): the hover
// veil. Unavailable: `aria-disabled` at `opacity-disabled`. On the phone a target of 48.
export const SEGMENTED_OPTION =
  'relative inline-flex h-full cursor-pointer items-center justify-center gap-1.5 rounded-full border-0 bg-transparent px-3 text-label whitespace-nowrap text-ink-muted touch-target group-data-block/seg:flex-1 motion-ok:transition-colors motion-ok:duration-fast motion-ok:ease-out not-aria-checked:not-aria-disabled:pointer-hover:text-ink not-aria-checked:not-aria-disabled:active:bg-tonal-hover aria-checked:bg-selected aria-checked:text-on-selected aria-disabled:cursor-not-allowed aria-disabled:opacity-disabled touch:gap-2 touch:px-4 touch:text-label-touch tv:gap-3 tv:px-6 tv:text-label-tv'

// An option that is an icon alone (Lista · Griglia), named by its label (tooltip and name): as
// wide as the track is tall inside.
export const SEGMENTED_ICON_ONLY =
  'w-seg-icon px-0 touch:w-seg-icon-touch touch:px-0 tv:w-seg-icon-tv tv:px-0'

export const SEGMENTED_ICON = 'icon size-icon-sm touch:size-icon tv:size-icon-lg'

// The chosen option's tick, in `selected-mark`, a stroke of 3, 2 before the words.
export const SEGMENTED_TICK =
  'mr-0.5 size-icon-sm flex-none stroke-3 text-selected-mark touch:size-icon tv:size-icon-lg'
