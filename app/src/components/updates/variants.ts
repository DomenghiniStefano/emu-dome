// X06 (Ridisegno 27, frame r13-x06): only where the Kit's Banner floats.

/** At the bottom right, 12 from the edges, `container-sm` wide, over the page (`z-toast`); in TV
 * on the TV margin, over the TV Snackbar's line (`update-tv-bottom`: a Snackbar arriving
 * meanwhile stays clear of it), as wide as its TV-sized words ask, up to a Dialog's width. */
export const UPDATE_CARD =
  'fixed right-3 bottom-3 z-toast w-sm max-w-full tv:right-layout-margin-tv tv:bottom-update-tv-bottom tv:w-auto tv:max-w-(--d-dialog-w)'
