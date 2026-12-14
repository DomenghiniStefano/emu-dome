// The context a container gives the controls inside it: `data-surface` on the container, read by
// the components through `in-data-[surface=…]:` (bundle.css writes these as rules on the
// container, `.ed-dialog .ed-btn--medium`, never as a prop of the button). A Medium button takes:
export const Surface = {
  // Over the game or an overlay (Dialog, Popover, Snackbar, the quick menu, Banner): the ink veil,
  // 10 % and 16 % under the pointer, so what is under it comes through.
  Overlay: 'overlay',
  // Inside the continue card: the ink veil at 12 %.
  Continue: 'continue',
  // Inside the hero: the plain tonal veil, no glass.
  Hero: 'hero',
  // Over a cover tile's picture: the thick glass with its blur.
  CoverTile: 'cover-tile',
} as const
export type Surface = (typeof Surface)[keyof typeof Surface]
