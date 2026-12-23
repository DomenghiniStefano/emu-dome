// The licences page's words (`about.lic`, Trello #44), pure: a row's name and line from the
// backend's `Licence` (EmuDome, a core, the other components). Nothing about a component is typed
// here: the names, licences and versions come from cores.lock and Cargo.toml through Rust.
import type { Licence } from '@/emu'
import type { Message } from '@/i18n/message'

/** A row's name: the app's or the core's own, the components' from the message files. */
export function licenceName(l: Licence): Message | string {
  switch (l.kind) {
    case 'app':
    case 'core':
      return l.name
    case 'components':
      return { key: 'about.licences.components' }
  }
}

/** A row's line: its licence and version (a core adds its consoles); the components say where
 * each one's licence is. */
export function licenceLine(l: Licence): Message {
  switch (l.kind) {
    case 'app':
      return { key: 'about.licences.appLine', params: { spdx: l.spdx, version: l.version } }
    case 'core':
      return {
        key: 'about.licences.coreLine',
        params: { spdx: l.spdx, version: l.version, consoles: l.consoles },
      }
    case 'components':
      return { key: 'about.licences.componentsLine' }
  }
}

/** A licence text cut at its blank lines, none empty. */
export function paragraphs(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .split(/\n(?:[ \t]*\n)+/)
    .map(p => p.replace(/^\n+|\n+$/g, ''))
    .filter(p => p.trim() !== '')
}

/** What one step of the controller shows at most, so that it fits the smallest window (a phone on
 * its side, 780 × 360) with the text's own wrapping: characters, and lines of the text. */
const STEP_CHARS = 400
const STEP_LINES = 8

/** A line too long for one step, cut after a sentence, else at a space; one with no space stays. */
function cutLine(line: string): string[] {
  if (line.length <= STEP_CHARS) return [line]
  // Near the middle of what is just over one step, so no word is left alone on the next.
  const most = Math.min(STEP_CHARS - 1, Math.ceil(line.length * 0.6))
  const sentence = line.lastIndexOf('. ', most) + 1
  const at = sentence > most / 3 ? sentence : line.lastIndexOf(' ', most)
  if (at <= 0 || line.slice(0, at).trim() === '') return [line]
  return [line.slice(0, at), ...cutLine(line.slice(at).trimStart())]
}

/** Whether `line` still fits the step `lines` is. */
const fits = (lines: string[], line: string) =>
  lines.length < STEP_LINES && lines.join('\n').length + line.length < STEP_CHARS

/** A paragraph in the parts the d-pad steps through: a table or a list of hundreds of lines is
 * taller than the window, and a focused element is scrolled into view whole. No word changes. */
function steps(para: string): string[] {
  const parts: string[][] = []
  for (const line of para.split('\n').flatMap(cutLine)) {
    const last = parts.at(-1)
    if (last && fits(last, line)) last.push(line)
    else parts.push([line])
  }
  return parts.map(lines => lines.join('\n'))
}

/** A licence text as the page draws it: its paragraphs, flowing, each in its steps. */
export const licenceText = (text: string): string[][] =>
  paragraphs(text).map(p => steps(reflowParagraph(p)))

const LIST_MARK = /^\s*(?:[-*\u2022]\s|\(?\d+[.)]\s|\(?[a-zA-Z][.)]\s)/
const BIG_INDENT = 8

const indentOf = (l: string) => (/^[ \t]*/.exec(l)?.[0] ?? '').replace(/\t/g, ' '.repeat(8)).length

/** One paragraph of a licence text made to flow: its hard-wrapped lines (cut at ~80 columns)
 * are joined with a space, so a narrow screen wraps them once, not twice. The first line keeps
 * its own indent (the GPL indents every body paragraph by 2); a continuation line loses its
 * indent (the hanging indent of a list item). A line starting a list item (`-`, `*`, `1.`,
 * `(a)`, `a)`) or indented by 8+ columns stays on its own line. A paragraph is kept whole when
 * it is one line, its first line is indented by 8+ (a centred title) or any line has a run of 3+
 * spaces between words (table-like). Words are never changed. */
export function reflowParagraph(para: string): string {
  const lines = para.split('\n')
  if (lines.length < 2) return para
  if (indentOf(lines[0] ?? '') >= BIG_INDENT || lines.some(l => /\S {3,}\S/.test(l))) return para
  let out = lines[0] ?? ''
  for (const line of lines.slice(1)) {
    if (indentOf(line) >= BIG_INDENT || LIST_MARK.test(line)) out += '\n' + line
    else out += (out.endsWith(' ') ? '' : ' ') + line.trimStart()
  }
  return out
}
