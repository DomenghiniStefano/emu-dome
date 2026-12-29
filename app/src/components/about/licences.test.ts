// @vitest-environment node
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Licence } from '@/emu'
import { licenceLine, licenceName, licenceText, paragraphs, reflowParagraph } from './licences'

/** The repository's own texts, as packaged (Vitest runs in app/). */
const repo = (file: string) => readFileSync(resolve(process.cwd(), '..', file), 'utf8')
const LICENCE = repo('LICENSE')
const THIRD_PARTY = repo('THIRD_PARTY.md')
const AZAHAR = repo('patches/azahar/azahar-bundled-LICENSES.txt')

const row = (over: Partial<Licence>): Licence => ({
  id: 'emudome',
  kind: 'app',
  name: 'EmuDome',
  consoles: '',
  spdx: 'GPL-3.0-or-later',
  version: '0.0.1',
  source: 'https://github.com/DomenghiniStefano/emu-dome',
  files: ['LICENSE.txt'],
  ...over,
})

describe('licences page', () => {
  it('names the app and the cores as Rust says, the components from the message files', () => {
    expect(licenceName(row({}))).toBe('EmuDome')
    expect(licenceName(row({ kind: 'core', name: 'mGBA' }))).toBe('mGBA')
    expect(licenceName(row({ kind: 'components', name: '' }))).toEqual({
      key: 'about.licences.components',
    })
  })

  it('a row says its licence and version, a core its consoles too', () => {
    expect(licenceLine(row({}))).toEqual({
      key: 'about.licences.appLine',
      params: { spdx: 'GPL-3.0-or-later', version: '0.0.1' },
    })
    expect(
      licenceLine(
        row({ kind: 'core', consoles: 'NDS', spdx: 'GPL-3.0-or-later', version: '1.4.0' }),
      ),
    ).toEqual({
      key: 'about.licences.coreLine',
      params: { spdx: 'GPL-3.0-or-later', version: '1.4.0', consoles: 'NDS' },
    })
    expect(licenceLine(row({ kind: 'components' }))).toEqual({
      key: 'about.licences.componentsLine',
    })
  })

  it('cuts a text at its blank lines, none empty, Windows line ends too', () => {
    expect(paragraphs('one\nline\n\n  \ntwo\r\n\r\nthree\n')).toEqual(['one\nline', 'two', 'three'])
    expect(paragraphs('\n\n')).toEqual([])
  })

  it('cuts a text in steps that fit a small window, every word kept in order', () => {
    const table = Array.from({ length: 60 }, (_, i) => `| crate-${i} | MIT OR Apache-2.0 |`)
    const sentence = 'This licence grants you a right you may use. '
    const url = `https://example.org/${'a'.repeat(900)}`
    const text = `short\n\n${table.join('\n')}\n\n${sentence.repeat(40)}\n\n${url}`
    const out = licenceText(text)
    expect(out).toHaveLength(4)
    expect(out[0]).toEqual(['short'])
    for (const step of [...(out[1] ?? []), ...(out[2] ?? [])]) {
      expect(step.length).toBeLessThanOrEqual(400)
      expect(step.split('\n').length).toBeLessThanOrEqual(8)
    }
    // A long line is cut after a sentence; a word with no space in it is never cut.
    expect(out[2]?.every(step => step.trimEnd().endsWith('.'))).toBe(true)
    expect(out[3]).toEqual([url])
    expect(out.flat().join('\n').split(/\s+/).filter(Boolean)).toEqual(
      text.split(/\s+/).filter(Boolean),
    )
  })

  it('keeps every word of the licences EmuDome ships', () => {
    const words = (s: string) => s.split(/\s+/).filter(Boolean)
    for (const text of [LICENCE, THIRD_PARTY, AZAHAR]) {
      expect(words(text).length).toBeGreaterThan(1000)
      expect(words(licenceText(text).flat().join('\n'))).toEqual(words(text))
    }
  })

  it('joins the hard-wrapped lines of a paragraph, words untouched', () => {
    const text = 'the program is\ndesigned for\nyou'
    expect(reflowParagraph(text)).toBe('the program is designed for you')
    expect(reflowParagraph(text).split(/\s+/)).toEqual(text.split(/\s+/))
  })

  it('joins a GPL body paragraph, keeping its 2-space indent on the first line', () => {
    const gpl =
      '  The licenses for most software and other practical works are designed\n' +
      'to take away your freedom to share and change the works.  By contrast,\n' +
      'the GNU General Public License is intended to guarantee your freedom to'
    expect(reflowParagraph(gpl)).toBe(
      '  The licenses for most software and other practical works are designed to take away your freedom to share and change the works.  By contrast, the GNU General Public License is intended to guarantee your freedom to',
    )
  })

  it('joins a GPL lettered item with its hanging continuation lines', () => {
    const item =
      '    a) The work must carry prominent notices stating that you modified\n' +
      '    it, and giving a relevant date.'
    expect(reflowParagraph(item)).toBe(
      '    a) The work must carry prominent notices stating that you modified it, and giving a relevant date.',
    )
  })

  it('keeps a centred GPL heading and a single line as they are', () => {
    const title =
      '                    GNU GENERAL PUBLIC LICENSE\n                       Version 3, 29 June 2007'
    expect(reflowParagraph(title)).toBe(title)
    expect(reflowParagraph('                            Preamble')).toBe(
      '                            Preamble',
    )
  })

  it('keeps each bullet of a BSD-3 notice on its line and joins its continuation', () => {
    const bsd =
      '* Redistributions of source code must retain copyright notices,\n' +
      '  this list of conditions and the following disclaimer.\n' +
      '* Redistributions in binary form must reproduce the above\n' +
      '  copyright notice, this list of conditions.'
    expect(reflowParagraph(bsd)).toBe(
      '* Redistributions of source code must retain copyright notices, this list of conditions and the following disclaimer.\n' +
        '* Redistributions in binary form must reproduce the above copyright notice, this list of conditions.',
    )
  })

  it('joins an MPL-2.0 notice and never changes a word', () => {
    const mpl =
      'This Source Code Form is subject to the terms of the Mozilla Public\n' +
      'License, v. 2.0. If a copy of the MPL was not distributed with this\n' +
      'file, You can obtain one at http://mozilla.org/MPL/2.0/.'
    const out = reflowParagraph(mpl)
    expect(out).not.toContain('\n')
    expect(out.split(/\s+/)).toEqual(mpl.split(/\s+/))
  })

  it('keeps a table-like paragraph and its indented list items', () => {
    expect(reflowParagraph('name    value\nother   thing')).toBe('name    value\nother   thing')
    expect(reflowParagraph('intro line\n  - a\n  - b')).toBe('intro line\n  - a\n  - b')
  })
})
