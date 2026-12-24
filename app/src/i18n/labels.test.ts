import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { i18n, t } from './index'
import {
  causeText,
  changedWhenLabel,
  lastPlayedLabel,
  saveOfWhenLabel,
  saveOnWhenLabel,
  saveWhenLabel,
  errorText,
  settingDateTimeLabel,
  stateLoadBlockText,
  timeAgoLabel,
  whenLabel,
} from './labels'
import type { StateLoadBlock } from '@/emu'
import { streamerMode } from '@/lib/streamerMode'

// i18n/index.ts follows `general.lang` through the bridge, which reads Tauri's internals.
vi.mock('@/emu', () => ({ emu: { settings: { onChanged: () => Promise.resolve(() => {}) } } }))

const at = (y: number, m: number, d: number, h = 12, min = 0) =>
  new Date(y, m - 1, d, h, min).getTime()
const NOW = at(2026, 11, 19, 10, 0)
const MINUTE = 60_000

beforeEach(() => {
  i18n.global.locale.value = 'en'
})
afterEach(() => {
  i18n.global.locale.value = 'en'
})

// The formats themselves are tested in lib/formats.test.ts; these check the app's wiring (its
// language and the user's zone).
describe('lastPlayedLabel', () => {
  it('says the day alone, never how many days ago', () => {
    expect(lastPlayedLabel(at(2026, 11, 19, 8), NOW)).toBe('today')
    expect(lastPlayedLabel(at(2026, 11, 18, 23), NOW)).toBe('yesterday')
    expect(lastPlayedLabel(at(2026, 11, 16), NOW)).toBe('Nov 16')
    expect(lastPlayedLabel(at(2025, 10, 2), NOW)).toBe('Oct 2, 2025')
  })
})

describe('saveWhenLabel', () => {
  it('says when inside a sentence', () => {
    i18n.global.locale.value = 'it'
    expect(saveWhenLabel(at(2026, 11, 19, 8, 12), NOW)).toBe('oggi alle 08:12')
    expect(saveWhenLabel(at(2026, 11, 12, 19, 2), NOW)).toBe('12 nov alle 19:02')
  })
})

describe('saveOfWhenLabel', () => {
  it('names a save by its time: «di oggi», «di ieri», «del 12 nov»', () => {
    i18n.global.locale.value = 'it'
    expect(saveOfWhenLabel(at(2026, 11, 19, 8, 12), NOW)).toBe('di oggi alle 08:12')
    expect(saveOfWhenLabel(at(2026, 11, 18, 22, 5), NOW)).toBe('di ieri alle 22:05')
    expect(saveOfWhenLabel(at(2026, 11, 12, 19, 2), NOW)).toBe('del 12 nov alle 19:02')
    expect(t('flow.crashSaved', { when: saveOfWhenLabel(at(2026, 11, 12, 19, 2), NOW) })).toBe(
      'Il salvataggio automatico del 12 nov alle 19:02 è al sicuro.',
    )
  })

  it('in English too', () => {
    expect(saveOfWhenLabel(at(2026, 11, 12, 19, 2), NOW)).toMatch(/^from Nov 12 at /)
    expect(
      t('flow.resumeWhenAuto', { when: saveOfWhenLabel(at(2026, 11, 19, 8, 12), NOW) }),
    ).toMatch(/^The automatic save is from today at /)
  })
})

describe('saveOnWhenLabel', () => {
  it('says when after a verb: «oggi», «ieri», «il 12 nov»', () => {
    i18n.global.locale.value = 'it'
    expect(saveOnWhenLabel(at(2026, 11, 19, 8, 12), NOW)).toBe('oggi alle 08:12')
    expect(saveOnWhenLabel(at(2026, 11, 18, 22, 5), NOW)).toBe('ieri alle 22:05')
    expect(saveOnWhenLabel(at(2026, 11, 12, 19, 2), NOW)).toBe('il 12 nov alle 19:02')
    i18n.global.locale.value = 'en'
    expect(saveOnWhenLabel(at(2026, 11, 12, 19, 2), NOW)).toMatch(/^on Nov 12 at /)
  })
})

describe('the article before a date, in Italian', () => {
  it('elides on the 1st, 8th and 11th, and only there', () => {
    i18n.global.locale.value = 'it'
    const on = (day: number) => at(2026, 11, day, 19, 2)
    expect(saveOfWhenLabel(on(1), NOW)).toBe('dell’1 nov alle 19:02')
    expect(saveOfWhenLabel(on(8), NOW)).toBe('dell’8 nov alle 19:02')
    expect(saveOfWhenLabel(on(11), NOW)).toBe('dell’11 nov alle 19:02')
    expect(saveOfWhenLabel(on(10), NOW)).toBe('del 10 nov alle 19:02')
    expect(saveOfWhenLabel(on(16), NOW)).toBe('del 16 nov alle 19:02')
    expect(saveOnWhenLabel(on(1), NOW)).toBe('l’1 nov alle 19:02')
    expect(saveOnWhenLabel(on(8), NOW)).toBe('l’8 nov alle 19:02')
    expect(saveOnWhenLabel(on(11), NOW)).toBe('l’11 nov alle 19:02')
    expect(saveOnWhenLabel(on(16), NOW)).toBe('il 16 nov alle 19:02')
  })

  it('leaves English as it is', () => {
    expect(saveOfWhenLabel(at(2026, 11, 8, 19, 2), NOW)).toMatch(/^from Nov 8 at /)
    expect(saveOnWhenLabel(at(2026, 11, 11, 19, 2), NOW)).toMatch(/^on Nov 11 at /)
  })
})

describe('whenLabel', () => {
  it('says today and yesterday with the time, then the day', () => {
    i18n.global.locale.value = 'it'
    expect(whenLabel(at(2026, 11, 19, 8, 12), NOW)).toBe('Oggi, 08:12')
    expect(whenLabel(at(2026, 11, 18, 22, 41), NOW)).toBe('Ieri, 22:41')
    expect(whenLabel(at(2026, 11, 12, 19, 2), NOW)).toBe('12 nov, 19:02')
    expect(whenLabel(at(2025, 11, 12, 19, 2), NOW)).toContain('2025')
  })
})

describe('changedWhenLabel', () => {
  it('says today or yesterday, then the day', () => {
    expect(changedWhenLabel(at(2026, 11, 19, 8), NOW)).toBe('today')
    expect(changedWhenLabel(at(2026, 11, 18, 8), NOW)).toBe('yesterday')
    expect(changedWhenLabel(at(2026, 11, 12, 8), NOW)).toBe('Nov 12')
    expect(changedWhenLabel(at(2025, 11, 12, 8), NOW)).toBe('Nov 12, 2025')
  })
})

describe('settingDateTimeLabel', () => {
  it('writes a date and time setting as a local date and time', () => {
    const text = settingDateTimeLabel('2004-01-02T13:05')
    expect(text).toContain('2004')
    expect(text).toContain('Jan 2')
    expect(text).toMatch(/1:05/)
  })
  it('shows a text that is not one as it is', () => {
    expect(settingDateTimeLabel('soon')).toBe('soon')
  })
})

describe('timeAgoLabel', () => {
  it('counts minutes under an hour', () => {
    expect(timeAgoLabel(NOW - 2 * MINUTE, NOW)).toBe('2 minutes ago')
    expect(timeAgoLabel(NOW - 59 * MINUTE, NOW)).toBe('59 minutes ago')
  })
  it('says this minute under half a minute', () => {
    expect(timeAgoLabel(NOW - 10_000, NOW)).toBe('this minute')
  })
  it('counts hours from the hour on', () => {
    expect(timeAgoLabel(NOW - 60 * MINUTE, NOW)).toBe('1 hour ago')
    expect(timeAgoLabel(NOW - 180 * MINUTE, NOW)).toBe('3 hours ago')
  })
  it('speaks the interface language', () => {
    i18n.global.locale.value = 'it'
    expect(timeAgoLabel(NOW - 2 * MINUTE, NOW)).toBe('2 minuti fa')
  })
})

describe('errorText', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('never shows an exception’s own message, only the generic text; the detail is logged', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const thrown = new TypeError("Cannot read properties of undefined (reading 'filter')")
    for (const locale of ['en', 'it'] as const) {
      i18n.global.locale.value = locale
      const text = errorText(thrown)
      expect(text).toBe(i18n.global.t('errors.unexpected'))
      expect(text).not.toContain('Cannot read')
      expect(text).not.toContain('{')
    }
    expect(warn).toHaveBeenCalledWith(expect.any(String), thrown)
  })
  it('gives the generic text to a string, null and a code with no text', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const generic = i18n.global.t('errors.unexpected')
    expect(errorText('boom')).toBe(generic)
    expect(errorText(null)).toBe(generic)
    expect(errorText({ code: 'notACodeWeKnow' })).toBe(generic)
  })
  it('names a core by its name, not by the id Rust sends (Trello #321)', () => {
    for (const locale of ['en', 'it'] as const) {
      i18n.global.locale.value = locale
      for (const code of ['documentNeedsPath', 'coreNeedsRestart'] as const) {
        const text = errorText({ code, params: { core: 'azahar' } })
        expect(text).toContain('Azahar')
        expect(text).not.toContain('azahar')
        expect(errorText({ code, params: { core: 'melondsds' } })).toContain('melonDS DS')
        // A core with no name in the message files keeps its id.
        expect(errorText({ code, params: { core: 'newcore' } })).toContain('newcore')
      }
    }
  })
  it('says the room a download needs and the room left in units, not bytes (Trello #331)', () => {
    for (const locale of ['en', 'it'] as const) {
      i18n.global.locale.value = locale
      const text = errorText({
        code: 'cloudDownloadNoRoom',
        params: { needed: 1_073_741_824, free: 5_242_880 },
      })
      expect(text).toMatch(/1\s?GB/)
      expect(text).toMatch(/5\s?MB/)
      expect(text).not.toContain('1073741824')
    }
  })
  it('in streamer mode «Apri» on a folder gone names no path (#471)', () => {
    const e = { code: 'libraryFolderUnreachable', params: { path: 'D:\\Private\\ROM\\GBA' } }
    expect(errorText(e)).toContain('D:\\Private\\ROM\\GBA')
    streamerMode.value = true
    try {
      const text = errorText(e)
      expect(text).not.toContain('Private')
      expect(text).toContain(i18n.global.t('library.folderUnnamed'))
    } finally {
      streamerMode.value = false
    }
  })
  it('keeps an ErrorCode’s own text', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(errorText({ code: 'nothingToUndo' })).toBe(i18n.global.t('errors.nothingToUndo'))
    expect(warn).not.toHaveBeenCalled()
  })
  it('tells a file error by its cause, never by a path (Trello #128)', () => {
    const path = '/storage/emulated/0/Download/ROMs/Pokemon Emerald (USA).gba'
    for (const locale of ['en', 'it'] as const) {
      i18n.global.locale.value = locale
      for (const cause of ['notFound', 'permissionDenied', 'other'] as const) {
        const text = errorText({
          code: 'romUnreadable',
          params: { file: 'Pokemon Emerald (USA).gba', path, cause },
        })
        expect(text).toBe(causeText('romUnreadable', cause))
        expect(text).not.toContain('/')
        expect(text).not.toContain('{')
      }
      const folder = errorText({
        code: 'saveFolderUnavailable',
        params: { folder: 'C:/data/saves/gba/1a', cause: 'permissionDenied' },
      })
      expect(folder).toContain(causeText('saveFolderUnavailable', 'permissionDenied'))
      expect(folder).not.toContain('C:/data')
    }
  })
  it('words a file of EmuDome’s own data by the shared set, a chosen folder by its own', () => {
    for (const locale of ['en', 'it'] as const) {
      i18n.global.locale.value = locale
      const data = i18n.global.t('errorCauses.data.permissionDenied')
      const slot = errorText({
        code: 'stateSaveFailed',
        params: { slot: 2, cause: 'permissionDenied' },
      })
      expect(slot).toContain(data)
      expect(slot).toContain('2')
      expect(
        errorText({ code: 'settingsReadFailed', params: { cause: 'permissionDenied' } }),
      ).toContain(data)
      const log = errorText({ code: 'logExportFailed', params: { cause: 'notFound' } })
      expect(log).toContain(i18n.global.t('errorCauses.logExportFailed.notFound'))
      expect(causeText('logExportFailed', 'notFound')).not.toBe(
        causeText('libraryWriteFailed', 'notFound'),
      )
    }
  })
  it('words a cover’s image and a sign-in by their reason, one text each (Trello #128)', () => {
    for (const locale of ['en', 'it'] as const) {
      i18n.global.locale.value = locale
      const covers = (['format', 'tooLarge', 'missing', 'other'] as const).map(reason =>
        errorText({ code: 'coverInvalid', params: { reason } }),
      )
      expect(new Set(covers).size).toBe(4)
      expect(covers[1]).toBe(i18n.global.t('errorReasons.coverInvalid.tooLarge'))
      const signIn = errorText({ code: 'cloudSignInFailed', params: { reason: 'notGranted' } })
      expect(signIn).toContain(i18n.global.t('errorReasons.cloudSignInFailed.notGranted'))
      for (const text of [...covers, signIn]) expect(text).not.toContain('{')
    }
  })
  it('says what to do without a technical detail for the codes that dropped theirs', () => {
    for (const code of [
      'openFailed',
      'coreIncompatible',
      'cloudOffline',
      'audioUnavailable',
      'updateCheckFailed',
      'licenceUnreadable',
    ] as const) {
      const text = errorText({ code })
      expect(text).toBe(i18n.global.t(`errors.${code}`))
      expect(text).not.toContain('{')
    }
  })
})

describe('stateLoadBlockText', () => {
  // Every reason Rust can send (a Record: typecheck fails when the generated union grows).
  const REASONS: Record<StateLoadBlock, true> = { vulkanNoTitleId: true }
  const reasons = Object.keys(REASONS) as StateLoadBlock[]

  it('has a text for every reason, in both languages', () => {
    for (const locale of ['en', 'it'] as const) {
      i18n.global.locale.value = locale
      for (const reason of reasons) {
        expect(i18n.global.te(`flow.loadBlock.${reason}`, locale)).toBe(true)
      }
    }
  })
  it('is what the refusal says', () => {
    for (const reason of reasons) {
      const refusal = { code: 'stateLoadUnsupported', params: { reason } }
      expect(errorText(refusal)).toBe(stateLoadBlockText(reason))
    }
  })
})
