// Game details › «Cheat» (L08 placeholder, #287): the list changes the tab sends to the backend,
// which saves the whole list and gives back what it kept. Pure.
import type { Cheat, CheatFormat, CheatProblemReason } from '@/emu'
import type { MessageKey } from '@/i18n/typed'

export const FORMAT_NAME: Record<CheatFormat, MessageKey> = {
  auto: 'details.cheats.formats.auto',
  gameShark: 'details.cheats.formats.gameShark',
  actionReplay: 'details.cheats.formats.actionReplay',
  codeBreaker: 'details.cheats.formats.codeBreaker',
  gameGenie: 'details.cheats.formats.gameGenie',
}
/** The format as a problem's sentence says it («un codice Action Replay»). */
export const FORMAT_KIND: Record<CheatFormat, MessageKey> = {
  auto: 'details.cheats.kinds.auto',
  gameShark: 'details.cheats.kinds.gameShark',
  actionReplay: 'details.cheats.kinds.actionReplay',
  codeBreaker: 'details.cheats.kinds.codeBreaker',
  gameGenie: 'details.cheats.kinds.gameGenie',
}
export const PROBLEM_TEXT: Record<CheatProblemReason, MessageKey> = {
  characters: 'details.cheats.problems.characters',
  length: 'details.cheats.problems.length',
  incomplete: 'details.cheats.problems.incomplete',
}

/** The format a code's line in the list names: the console's only one, else the code's own;
 * none for «Automatico», which says nothing about it. */
export function namedFormat(c: Cheat, formats: readonly CheatFormat[]): CheatFormat | undefined {
  const format = formats.length === 1 ? formats[0] : c.format
  return format === 'auto' ? undefined : format
}

/** `list` with the cheat at `index` switched to `enabled`. */
export function switched(list: readonly Cheat[], index: number, enabled: boolean): Cheat[] {
  return list.map((c, i) => (i === index ? { ...c, enabled } : c))
}

/** `list` without the cheat at `index`. */
export function removed(list: readonly Cheat[], index: number): Cheat[] {
  return list.filter((_, i) => i !== index)
}

/** `list` with `cheat`, removed from `index`, back there (at the end of a shorter list). */
export function restored(list: readonly Cheat[], cheat: Cheat, index: number): Cheat[] {
  return [...list.slice(0, index), cheat, ...list.slice(index)]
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
export function added(
  list: readonly Cheat[],
  name: string,
  code: string,
  format: CheatFormat,
): Cheat[] {
  return [...list, { name: name.trim(), code: normalizedCode(code), enabled: true, format }]
}

/** `list` with the cheat at `index` given a new name, code and format («Modifica il codice»); on
 * or off as it was. */
export function edited(
  list: readonly Cheat[],
  index: number,
  name: string,
  code: string,
  format: CheatFormat,
): Cheat[] {
  return list.map((c, i) =>
    i === index ? { ...c, name: name.trim(), code: normalizedCode(code), format } : c,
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
