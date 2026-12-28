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

/**
 * A typed code with one line per row: each line trimmed, blank lines dropped, CRLF and a pasted
 * `+` kept as the user wrote them (the backend's `core_code` joins the lines with `+`, RetroArch's
 * form, and splits the words of a line itself).
 */
export function normalizedCode(code: string): string {
  return code
    .split(/\r\n|\r|\n/)
    .map(line => line.trim())
    .filter(Boolean)
    .join('\n')
}

/** `list` with a new cheat at the end, on: what the user typed is the cheat they want now. */
export function added(list: readonly Cheat[], name: string, code: string): Cheat[] {
  return [...list, { name: name.trim(), code: normalizedCode(code), enabled: true }]
}

/** `list` with the cheat at `index` given a new name and code («Modifica il codice»); on or off
 * as it was. */
export function edited(list: readonly Cheat[], index: number, name: string, code: string): Cheat[] {
  return list.map((c, i) =>
    i === index ? { ...c, name: name.trim(), code: normalizedCode(code) } : c,
  )
}

/** How many lines a cheat's code has («2 righe» under its name). */
export function codeLines(code: string): number {
  return normalizedCode(code).split('\n').filter(Boolean).length
}

/** Whether a typed code has anything in it (the backend refuses one without). */
export function hasCode(code: string): boolean {
  return code.trim() !== ''
}

/** What names a cheat on screen: its name, else its code on one line. */
export function cheatTitle(c: Cheat): string {
  return c.name.trim() || c.code.split(/\s+/).filter(Boolean).join(' ')
}
