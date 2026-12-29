import { describe, expect, it, vi } from 'vitest'

import {
  folderMode,
  movedNotice,
  moveBar,
  SavesFolderMode,
  SavesFolderStep,
  stepAfterFailure,
} from './savesFolder'

// `isErrorCode` (i18n/labels) reaches emu.ts through the streamer mode; the bridge is not needed.
vi.mock('@/emu', () => ({ emu: {} }))

describe('the bar of the saves’ move', () => {
  it('has no known length before the first file, nor with nothing to copy', () => {
    expect(moveBar(null)).toEqual({ value: null, max: 100, files: 0, total: 0 })
    expect(moveBar({ files: 0, totalFiles: 3, bytes: 0, totalBytes: 0 })).toEqual({
      value: null,
      max: 100,
      files: 0,
      total: 3,
    })
  })

  it('goes by the bytes copied and counts the files', () => {
    expect(moveBar({ files: 2, totalFiles: 5, bytes: 300, totalBytes: 1200 })).toEqual({
      value: 300,
      max: 1200,
      files: 2,
      total: 5,
    })
  })
})

describe('what the toast says once the saves moved', () => {
  it('names where they went, the files left behind, what was not EmuDome’s, the leftovers', () => {
    expect(
      movedNotice({
        folder: 'D:/Saves',
        custom: true,
        files: 8,
        left: 0,
        others: 0,
        setAside: false,
      }),
    ).toEqual({ key: 'savesFolder.done', left: 0, others: 0, setAside: false })
    expect(
      movedNotice({
        folder: 'C:/data/saves',
        custom: false,
        files: 8,
        left: 2,
        others: 3,
        setAside: true,
      }),
    ).toEqual({ key: 'savesFolder.doneHome', left: 2, others: 3, setAside: true })
  })
})

describe('what the Dialog does', () => {
  const base = { folder: 'E:/Saves', custom: true, unfinished: null, movable: true }

  it('moves the saves when they can be used where they are', () => {
    expect(folderMode(null)).toBe(SavesFolderMode.Move)
    expect(folderMode({ ...base, problem: null })).toBe(SavesFolderMode.Move)
  })

  it('asks where they are when their folder is gone or its record unreadable', () => {
    expect(
      folderMode({
        ...base,
        problem: { code: 'savesFolderMissing', params: { folder: 'E:/Saves' } },
      }),
    ).toBe(SavesFolderMode.Find)
    expect(
      folderMode({
        ...base,
        custom: false,
        problem: { code: 'savesLocationUnreadable', params: { cause: 'other' } },
      }),
    ).toBe(SavesFolderMode.Find)
  })
})

describe('where the Dialog goes after a move or a choice that did not happen', () => {
  it('offers the saves a folder holds of its own, nothing copied', () => {
    const refused = { code: 'savesMoveFolderNotEmpty', params: {} }
    expect(stepAfterFailure(refused)).toBe(SavesFolderStep.Adopt)
  })

  it('goes back to the first step for anything else, a folder gone meanwhile too', () => {
    const failures = [
      { code: 'savesMoveFailed', params: { cause: 'notFound' } },
      { code: 'savesFolderMissing', params: { folder: 'E:/Saves' } },
      { code: 'savesRelocateUnfinished', params: {} },
      new Error('not a code'),
    ]
    for (const e of failures) expect(stepAfterFailure(e)).toBe(SavesFolderStep.Where)
  })
})
