// @vitest-environment node
// The typographic form of every text in both message files (the design system Kit's «Testi»
// rules): typographic apostrophes, the language's own quotes («» in Italian, “ ” in English, never
// a straight `"`), the ellipsis «…» (never three dots), no exclamation marks, and no «+» between
// two key names (a shortcut is written with «insieme» /
// "together", or drawn as Kbd by the interface). Each rule is shown failing on its fixture below.
// Blind spots: final full stops (they depend on where a text is shown, held by review), a key
// name the pattern does not know (a plain word such as «su»), and texts built outside these files.
import { describe, expect, it } from 'vitest'
import enMessages from './en.json'
import itMessages from './it.json'

type Messages = { [key: string]: string | Messages }
type Lang = 'it' | 'en'

/** Names of keys and buttons a shortcut can join with «+». */
const KEY = String.raw`(?:L[1-3]|R[1-3]|[LR]B|[LR]T|ZL|ZR|Select|Start|Ctrl|Shift|Alt|Tab|Esc|F\d{1,2}|[A-Z])`
const PLUS_BETWEEN_KEYS = new RegExp(String.raw`(?<![\w{])${KEY}\s*\+\s*(?:${KEY}|[←→↑↓])(?![\w}])`)

/** What is wrong with one text's form, as short rule names. */
function formProblems(lang: Lang, text: string): string[] {
  const out: string[] = []
  if (text.includes("'")) out.push('straightApostrophe')
  if (text.includes('"')) out.push('straightQuote')
  if (text.includes('...')) out.push('threeDots')
  if (text.includes('!')) out.push('exclamation')
  if (lang === 'en' && /[«»]/.test(text)) out.push('italianQuotes')
  if (lang === 'it' && /[“”]/.test(text)) out.push('englishQuotes')
  if (PLUS_BETWEEN_KEYS.test(text)) out.push('plusBetweenKeys')
  return out
}

function flatten(messages: Messages, prefix = '', out = new Map<string, string>()) {
  for (const [key, value] of Object.entries(messages)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'string') out.set(path, value)
    else flatten(value, path, out)
  }
  return out
}

describe('the form of the texts', () => {
  it('sees each rule broken on its fixture', () => {
    expect(formProblems('it', "L'emulatore")).toEqual(['straightApostrophe'])
    expect(formProblems('en', 'Press "Sync now"')).toEqual(['straightQuote'])
    expect(formProblems('it', 'Importa un salvataggio...')).toEqual(['threeDots'])
    expect(formProblems('en', 'Fatto!')).toEqual(['exclamation'])
    expect(formProblems('en', 'Press «Sync now»')).toEqual(['italianQuotes'])
    expect(formProblems('it', 'Premi “Sincronizza ora”')).toEqual(['englishQuotes'])
    expect(formProblems('it', 'Sul controller: L3 + X.')).toEqual(['plusBetweenKeys'])
    expect(formProblems('en', 'Hold L3 + R2')).toEqual(['plusBetweenKeys'])
    expect(formProblems('en', 'Ctrl+S')).toEqual(['plusBetweenKeys'])
    expect(formProblems('it', 'L3 + ← →')).toEqual(['plusBetweenKeys'])
  })

  it('lets the right form through', () => {
    expect(formProblems('it', 'L’emulatore di «Pocket Quest»')).toEqual([])
    expect(formProblems('it', 'Importa un salvataggio…')).toEqual([])
    expect(formProblems('en', 'The emulator of “Pocket Quest” isn’t there')).toEqual([])
    expect(formProblems('it', 'Sul controller: L3 e X insieme.')).toEqual([])
    expect(formProblems('it', 'Gioco + 1 rapido · {size}')).toEqual([])
    expect(formProblems('it', '{modifier} + {button}')).toEqual([])
  })

  it.each([
    ['it', itMessages],
    ['en', enMessages],
  ] as const)('holds in %s.json', (lang, messages) => {
    const wrong = [...flatten(messages as Messages)]
      .map(([key, text]) => [key, formProblems(lang, text)] as const)
      .filter(([, problems]) => problems.length > 0)
      .map(([key, problems]) => `${key}: ${problems.join(', ')}`)
    expect(wrong).toEqual([])
  })
})
