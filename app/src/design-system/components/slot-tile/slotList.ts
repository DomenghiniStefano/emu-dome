import type { InjectionKey, Ref } from 'vue'
import { SLOTS_SHOWN, SlotListForm } from './variants'

/** The list's form, for its rows. */
export const SLOT_LIST_FORM: InjectionKey<Ref<SlotListForm>> = Symbol('slot-list-form')

/** The game's list: a row past the 3 newest is hidden while the list is closed. */
export const slotHidden = (form: SlotListForm, open: boolean, index: number) =>
  form === SlotListForm.Game && !open && index >= SLOTS_SHOWN

/** How many rows «Mostra altri N» shows: none with 3 slots or fewer. */
export const slotsMore = (form: SlotListForm, count: number) =>
  form === SlotListForm.Game ? Math.max(0, count - SLOTS_SHOWN) : 0

/** FLIP (DS.md §4 «Motion», «Slot che cambia posto»): where each row was before the new order
 * (`before`) and is now (`after`), the move it starts from, in px; a row that did not move: none. */
export function flipFrom(before: DOMRect | undefined, after: DOMRect) {
  if (!before) return undefined
  const x = before.left - after.left
  const y = before.top - after.top
  return x === 0 && y === 0 ? undefined : { x, y }
}
