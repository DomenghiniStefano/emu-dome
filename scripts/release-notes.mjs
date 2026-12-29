// «Novità» (Trello #209): `release-notes.json` at the repository's root, one entry per version
// (`{ "<x.y.z>": { "en": ["…"], "it": ["…"] } }`, one line per change), written by hand before a
// release (docs/release.md). The app reads it at build time (crates/emudome-core/src/news.rs,
// whose test holds every entry to the same rules as here); this script is the release's side.
//
//   node scripts/release-notes.mjs check <version>
//       The entry of <version> is there and complete (used by scripts/release.mjs before the
//       version commit, for the version it is about to make).
//   node scripts/release-notes.mjs whatsnew <version> <dir>
//       Writes Google Play's «What's new» files of <version> into <dir>: `whatsnew-en-US` and
//       `whatsnew-it-IT`, a bullet per line (as news.rs `play_text`), each at most 500 characters
//       (Play's limit). Run by .github/workflows/play-release.yml before the upload.
//   node scripts/release-notes.mjs --self-test
//       Each rule on a broken input first, then the repository's own file.
//
// Blind spots: whether the lines say what the release changed (a person reads them), and whether
// Google Play accepts a language the store listing does not have (only an upload can say).

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
export const NOTES_FILE = path.join(ROOT, 'release-notes.json')

/** Google Play's most characters for one language's «What's new». */
export const PLAY_LIMIT = 500

/** Each language of the notes and the file Google Play reads it from (BCP 47). */
const PLAY_FILES = { en: 'whatsnew-en-US', it: 'whatsnew-it-IT' }

class Failure extends Error {}
const fail = message => {
  throw new Failure(message)
}

const isVersion = v => /^\d+\.\d+\.\d+$/.test(v)

/** One language's lines as Google Play shows them: a bullet each, one per line. */
export const playText = lines => lines.map(l => `• ${l}`).join('\n')

/** The notes of a file's text, by version; a broken file fails. */
export function parseNotes(text) {
  let notes
  try {
    notes = JSON.parse(text)
  } catch (e) {
    fail(`release-notes.json is not JSON: ${e.message}`)
  }
  if (notes === null || typeof notes !== 'object' || Array.isArray(notes))
    fail('release-notes.json is not an object of versions')
  return notes
}

/** What is wrong with the notes of `version`, as sentences; empty when the entry is complete. */
export function entryProblems(notes, version) {
  if (!isVersion(version)) return [`«${version}» is not x.y.z`]
  const entry = notes[version]
  if (!entry) return [`release-notes.json has no entry for ${version}: write it first (docs/release.md)`]
  return Object.keys(PLAY_FILES).flatMap(lang => {
    const lines = entry[lang]
    if (!Array.isArray(lines) || lines.length === 0) return [`${version} has no ${lang} lines`]
    if (lines.some(l => typeof l !== 'string' || l.trim() === ''))
      return [`${version} has an empty ${lang} line`]
    const chars = [...playText(lines)].length
    return chars > PLAY_LIMIT
      ? [`${version} ${lang}: ${chars} characters, Google Play takes ${PLAY_LIMIT}`]
      : []
  })
}

/** Every entry's problems, and the versions that are not x.y.z. */
export function fileProblems(notes) {
  return Object.keys(notes).flatMap(v => entryProblems(notes, v))
}

export const readNotes = (file = NOTES_FILE) => parseNotes(fs.readFileSync(file, 'utf8'))

/** The problems of `version`'s entry in the repository's file, as sentences (a broken file
 * included); empty when it is there and complete. For scripts/release.mjs. */
export function notesProblems(version) {
  try {
    return entryProblems(readNotes(), version)
  } catch (e) {
    if (e instanceof Failure) return [e.message]
    throw e
  }
}

/** Fails with the problems of `version`'s entry. */
export function checkEntry(version, notes = readNotes()) {
  const problems = entryProblems(notes, version)
  if (problems.length > 0) fail(problems.join('\n'))
}

/** Writes Google Play's files of `version` into `dir`. */
export function writeWhatsNew(version, dir, notes = readNotes()) {
  checkEntry(version, notes)
  fs.mkdirSync(dir, { recursive: true })
  for (const [lang, file] of Object.entries(PLAY_FILES))
    fs.writeFileSync(path.join(dir, file), `${playText(notes[version][lang])}\n`)
  console.log(`wrote ${Object.values(PLAY_FILES).join(', ')} of ${version} into ${dir}`)
}

function selfTest() {
  const caught = []
  const expectFail = (what, f) => {
    try {
      f()
    } catch (e) {
      if (e instanceof Failure) {
        caught.push(what)
        return
      }
      throw e
    }
    throw new Error(`self-test: ${what} was not refused`)
  }
  const good = { en: ['Fixed'], it: ['Corretto'] }
  expectFail('not JSON', () => parseNotes('{'))
  expectFail('not an object', () => parseNotes('[]'))
  expectFail('no entry', () => checkEntry('1.0.0', { '0.9.0': good }))
  expectFail('a version that is not x.y.z', () => checkEntry('1.0', { '1.0': good }))
  expectFail('no Italian', () => checkEntry('1.0.0', { '1.0.0': { en: ['Fixed'] } }))
  expectFail('an empty line', () => checkEntry('1.0.0', { '1.0.0': { ...good, it: [' '] } }))
  expectFail('past Play\'s limit', () =>
    checkEntry('1.0.0', { '1.0.0': { ...good, en: ['x'.repeat(PLAY_LIMIT)] } }),
  )
  checkEntry('1.0.0', { '1.0.0': good })

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emudome-release-notes-'))
  try {
    writeWhatsNew('1.0.0', dir, { '1.0.0': { en: ['A', 'B'], it: ['C'] } })
    const en = fs.readFileSync(path.join(dir, 'whatsnew-en-US'), 'utf8')
    if (en !== '• A\n• B\n') throw new Error(`self-test: unexpected whatsnew-en-US ${JSON.stringify(en)}`)
    if (!fs.existsSync(path.join(dir, 'whatsnew-it-IT'))) throw new Error('self-test: no whatsnew-it-IT')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }

  const problems = fileProblems(readNotes())
  if (problems.length > 0) fail(`release-notes.json:\n  ${problems.join('\n  ')}`)
  console.log(`self-test: all ${caught.length} broken inputs caught; release-notes.json is complete`)
}

function main() {
  const [command, ...rest] = process.argv.slice(2)
  try {
    if (command === 'check' && rest.length === 1) {
      checkEntry(rest[0])
      console.log(`release-notes.json: ${rest[0]} is there and complete`)
    } else if (command === 'whatsnew' && rest.length === 2) writeWhatsNew(rest[0], rest[1])
    else if (command === '--self-test' && rest.length === 0) selfTest()
    else fail('usage: release-notes.mjs check <version> | whatsnew <version> <dir> | --self-test')
    return 0
  } catch (e) {
    if (!(e instanceof Failure)) throw e
    console.error(`release-notes: ${e.message}`)
    return 1
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main()
