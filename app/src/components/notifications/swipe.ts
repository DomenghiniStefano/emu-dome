// The phone's swipe to delete a notification (#386, mockup A «scorri a sinistra»), pure: a drag
// mostly sideways and to the left moves the row with the finger; past SWIPE_REMOVE_PX it deletes
// the notification on release, else the row springs back. A drag mostly up or down is the list's
// scroll and never moves the row.

/** How far to the left a row must be dragged to go, in CSS px. */
export const SWIPE_REMOVE_PX = 96

const sideways = (dx: number, dy: number) => Math.abs(dx) > Math.abs(dy)

/** Where the row sits while dragged `dx`, `dy` from where the finger landed. */
export const swipeOffset = (dx: number, dy: number) => (sideways(dx, dy) && dx < 0 ? dx : 0)

/** Whether letting go there deletes it. */
export const swipeRemoves = (dx: number, dy: number) => sideways(dx, dy) && dx < -SWIPE_REMOVE_PX
