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

/** A licence text cut at its blank lines, none empty: the page's steps through it. */
export function paragraphs(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .split(/\n(?:[ \t]*\n)+/)
    .map(p => p.replace(/^\n+|\n+$/g, ''))
    .filter(p => p.trim() !== '')
}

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
