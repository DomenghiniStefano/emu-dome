// The quick saves of the menu (G07, G08): how many tiles the main screen shows, the labels of
// Carica and of the slots. (How many slots there are: details/gameSaves.ts.)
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

/** Carica's label: from the auto slot, from slot N, or that slot N is empty. */
export function loadLabel(slot: number, empty: boolean): Message {
  if (isAutoSlot(slot)) return { key: 'qm.loadAuto' }
  if (empty) return { key: 'qm.emptySlot', params: { slot } }
  return { key: 'qm.loadSlot', params: { slot } }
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
