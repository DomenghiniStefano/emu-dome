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
 * «Tutti gli slot» (Ridisegno 2 · 10, frames a06-0xx): the full slots from the newest to the
 * oldest, the automatic one among them, then one free slot, the first numbered one empty; never
 * more than one «Slot libero». The order follows the last save, so a slot just saved climbs to the
 * top (SlotList moves it, FLIP 280).
 */
export function slotsByNewest(slots: readonly SlotInfo[]): SlotInfo[] {
  const full = slots
    .filter(s => s.savedAt !== null)
    .sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0))
  const free = slots.find(s => s.savedAt === null && !isAutoSlot(s.slot))
  return free ? [...full, free] : full
}

/** The strip's cells on the computer and in TV: the first `count` of `ordered`, the chosen slot
 * always among them (in the last cell when it is older). */
export function stripSlots(ordered: readonly SlotInfo[], chosen: number, count = 3): SlotInfo[] {
  const head = ordered.slice(0, count)
  if (head.some(s => s.slot === chosen)) return head
  const picked = ordered.find(s => s.slot === chosen)
  return picked ? [...head.slice(0, count - 1), picked] : head
}
