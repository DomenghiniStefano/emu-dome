// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { LibraryFolder, LibraryGame } from '@/emu'
import {
  coverDescription,
  deviceLine,
  documentFolder,
  gameFacts,
  isDocument,
  playFacts,
} from './gameFiles'

const t = (key: string, values?: Record<string, unknown>) =>
  values ? `${key} ${JSON.stringify(values)}` : key

const game = (over: Partial<LibraryGame>): LibraryGame =>
  ({
    id: 'gba:0123abcd',
    console: 'gba',
    cover: 'generated',
    region: 'europe',
    version: 1,
    code: 'ABCD',
    core: 'mgba',
    ...over,
  }) as LibraryGame

describe('gameFacts', () => {
  it('lists region, version, code, hash and engine', () => {
    expect(gameFacts(game({}), t)).toEqual([
      { label: 'details.files.region', value: 'details.region.europe' },
      { label: 'details.files.version', value: '1.1' },
      { label: 'details.files.code', value: 'ABCD' },
      { label: 'details.files.hash', value: '0123abcd', mono: true },
      { label: 'details.files.engine', value: 'details.files.core.mgba' },
    ])
  })

  it('never shows the code made for a Game Boy game', () => {
    for (const console of ['gb', 'gbc'] as const) {
      const labels = gameFacts(game({ console, code: 'ZELDA:01:A' }), t).map(f => f.label)
      expect(labels).not.toContain('details.files.code')
    }
  })

  it('leaves out what the header does not have', () => {
    const labels = gameFacts(game({ region: null, version: null, code: null }), t).map(f => f.label)
    expect(labels).toEqual(['details.files.hash', 'details.files.engine'])
  })

  it('shows a 3DS title ID in upper case and its version as a number', () => {
    const facts = gameFacts(
      game({ id: '3ds:0004000000abcdef0002', console: '3ds', version: 2, core: 'azahar' }),
      t,
    )
    expect(facts).toContainEqual({ label: 'details.files.version', value: '2' })
    expect(facts).toContainEqual({
      label: 'details.files.titleId',
      value: '0004000000ABCDEF',
      mono: true,
    })
  })
})

describe('coverDescription', () => {
  it('says what each kind of cover is made of', () => {
    expect(coverDescription(game({ cover: 'generated' }), t)).toBe('library.cover.generatedDesc')
    expect(coverDescription(game({ cover: 'icon' }), t)).toBe('library.cover.icon')
    expect(coverDescription(game({ cover: 'user' }), t)).toBe('library.cover.user')
  })
})

describe('deviceLine', () => {
  it('names the phone, else the computer', () => {
    expect(deviceLine('phone', t)).toBe('details.files.onPhone')
    expect(deviceLine('desktop', t)).toBe('details.files.onComputer')
    expect(deviceLine(null, t)).toBe('details.files.onComputer')
  })
})

describe('playFacts', () => {
  const time = (secs: number) => `${secs}s`
  const played = (over: Partial<LibraryGame>) =>
    game({ lastPlayed: 1, playTimeSecs: 90, playHereSecs: 90, playElsewhere: [], ...over })

  it('says nothing for a game never played', () => {
    expect(playFacts(game({ lastPlayed: null, playElsewhere: [] }), t, time)).toEqual([])
  })

  it('gives the total alone when only this device played it', () => {
    expect(playFacts(played({}), t, time)).toEqual([
      { label: 'details.files.playTime', value: '90s' },
    ])
  })

  it('gives the total, this device and each other device when others played it (#185)', () => {
    const facts = playFacts(
      played({
        playTimeSecs: 7290,
        playHereSecs: 90,
        playElsewhere: [
          { deviceId: 'old', device: 'Galaxy A71', playTimeSecs: 7200, lastPlayed: 5 },
        ],
      }),
      t,
      time,
    )
    expect(facts).toEqual([
      { label: 'details.files.playTime', value: '7290s' },
      { label: 'details.files.playHere', value: '90s' },
      { label: 'details.files.playOn {"device":"Galaxy A71"}', value: '7200s' },
    ])
  })
})

describe('documents (#239)', () => {
  const tree = 'content://com.android.externalstorage.documents/tree/primary%3AROMs'
  const doc = { path: `${tree}/document/primary%3AROMs%2Fgame.gba`, folder: tree }
  const folder: LibraryFolder = {
    path: tree,
    name: 'ROMs',
    title: 'ROMs',
    picked: true,
    access: 'reachable',
  }
  const folders = [folder]

  it('tells a document from a path', () => {
    expect(isDocument(doc)).toBe(true)
    expect(isDocument({ path: 'C:/Games/game.gba' })).toBe(false)
  })

  it('names the picked folder as Android shows it', () => {
    expect(documentFolder(doc, folders, 'unnamed')).toBe('ROMs')
  })

  it('uses the unnamed word while the provider has no name for the folder', () => {
    expect(documentFolder(doc, [{ ...folder, name: null }], 'unnamed')).toBe('unnamed')
    expect(documentFolder(doc, [], 'unnamed')).toBe('unnamed')
  })

  it('has no folder for a game added as a file, nor for a path', () => {
    expect(documentFolder({ ...doc, folder: null }, folders, 'unnamed')).toBeNull()
    expect(documentFolder({ path: 'C:/Games/game.gba', folder: 'C:/Games' }, [], 'u')).toBeNull()
  })
})
