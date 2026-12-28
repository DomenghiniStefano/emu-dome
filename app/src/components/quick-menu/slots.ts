// The quick saves of the menu (G07, G08): how many tiles the main screen shows, the names of the
// slots, the line of a load. (How many slots there are: details/gameSaves.ts.)
import { isAutoSlot, type SlotInfo } from '@/emu'
import type { Message } from '@/i18n/message'

/** Tiles on the main screen: Automatico + slots 1–4 on desktop, Automatico + 1–2 on the phone. */
export function mainSlotCount(sheet: boolean): number {
  return sheet ? 3 : 5
}

export function isEmptySlot(slot: SlotInfo | undefined): boolean {
  return !slot || slot.savedAt === null
}

export function slotName(slot: number): Message {
  return isAutoSlot(slot) ? { key: 'qm.auto' } : { key: 'qm.slot', params: { slot } }
}

/** The line of a load that can be undone (G17): from the auto slot or from slot N. `resumed`:
 * the load was the game's start from its newest save (#411), not one the user asked for. */
export function loadedLine(slot: number, resumed = false): Message {
  if (resumed) {
    return isAutoSlot(slot)
      ? { key: 'toast.autoResumed' }
      : { key: 'toast.resumed', params: { slot } }
  }
  return isAutoSlot(slot)
    ? { key: 'toast.autoLoaded' }
    : { key: 'toast.stateLoaded', params: { slot } }
}

/**
 * The slot after one step of «Slot successivo» / «Slot precedente» chosen from the search: the
 * numbered slots in order, wrapping around; from the auto slot (or one not listed) the first or
 * the last. With no numbered slot, `chosen` stays.
 */
export function steppedSlot(slots: readonly number[], chosen: number, forward: boolean): number {
  const numbered = slots.filter(s => !isAutoSlot(s))
  const i = numbered.indexOf(chosen)
  const n = numbered.length
  if (n === 0) return chosen
  if (i < 0) return (forward ? numbered[0] : numbered[n - 1]) ?? chosen
  return numbered[(i + (forward ? 1 : n - 1)) % n] ?? chosen
}

/**
 * The menu's one «Slot libero» (DS.md «QuickMenu»): the chosen slot when it is a numbered one still
 * empty (F2 / F3 or a deleted save may pick it), else the free slot the menu opened with while it is
 * still empty (`opening`; undefined: not known yet, the first empty numbered one). One just saved
 * into is not replaced by the next empty one until the menu opens again (SCHERMATE «Tutti gli
 * slot»). Null: none.
 */
export function freeSlot(
  slots: readonly SlotInfo[],
  chosen: number,
  opening?: number | null,
): number | null {
  const empty = (n: number) => slots.some(s => s.slot === n && s.savedAt === null)
  if (!isAutoSlot(chosen) && empty(chosen)) return chosen
  if (opening === undefined)
    return slots.find(s => s.savedAt === null && !isAutoSlot(s.slot))?.slot ?? null
  return opening !== null && empty(opening) ? opening : null
}

/**
 * «Tutti gli slot» (Ridisegno 2 · 10, frames a06-0xx): the full slots from the newest to the
 * oldest, the automatic one among them, then the free slot (`free`, freeSlot); never more than one
 * «Slot libero». The order follows the last save, so a slot just saved climbs to the top (SlotList
 * moves it, FLIP 280).
 */
export function slotsByNewest(slots: readonly SlotInfo[], free: number | null): SlotInfo[] {
  const full = slots
    .filter(s => s.savedAt !== null)
    .sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0))
  const empty = slots.find(s => s.slot === free && s.savedAt === null)
  return empty ? [...full, empty] : full
}

/**
 * The strip's cells on the computer and in TV (DS.md «QuickMenu», frame a06-007): the automatic
 * slot and the quick slot, each when full, by date, then the free slot. A full chosen slot that is
 * none of these takes the place of its kind (an automatic one Automatico's, a numbered one the
 * quick slot's), so the chosen slot is always in sight.
 */
export function stripSlots(
  slots: readonly SlotInfo[],
  chosen: number,
  quick: number,
  free: number | null,
): SlotInfo[] {
  const full = slotsByNewest(slots, null)
  const pick = full.find(s => s.slot === chosen)
  const auto = pick && isAutoSlot(pick.slot) ? pick : full.find(s => isAutoSlot(s.slot))
  const numbered =
    pick && !isAutoSlot(pick.slot) ? pick : full.find(s => s.slot === quick && !isAutoSlot(s.slot))
  const kept = full.filter(s => s === auto || s === numbered)
  const empty = slots.find(s => s.slot === free && s.savedAt === null)
  return empty ? [...kept, empty] : kept
}
