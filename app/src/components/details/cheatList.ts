// Game details › «Cheat» (L08 placeholder, #287): the list changes the tab sends to the backend,
// which saves the whole list and gives back what it kept. Pure.
import type { Cheat } from '@/emu'

/** `list` with the cheat at `index` switched to `enabled`. */
export function switched(list: readonly Cheat[], index: number, enabled: boolean): Cheat[] {
  return list.map((c, i) => (i === index ? { ...c, enabled } : c))
}

/** `list` without the cheat at `index`. */
export function removed(list: readonly Cheat[], index: number): Cheat[] {
  return list.filter((_, i) => i !== index)
}

/** `list` with a new cheat at the end, on: what the user typed is the cheat they want now. */
export function added(list: readonly Cheat[], name: string, code: string): Cheat[] {
  return [...list, { name: name.trim(), code: code.trim(), enabled: true }]
}

/** Whether a typed code has anything in it (the backend refuses one without). */
export function hasCode(code: string): boolean {
  return code.trim() !== ''
}

/** What names a cheat on screen: its name, else its code on one line. */
export function cheatTitle(c: Cheat): string {
  return c.name.trim() || c.code.split(/\s+/).filter(Boolean).join(' ')
}
