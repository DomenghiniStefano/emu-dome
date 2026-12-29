import { describe, expect, it } from 'vitest'
import { movedNotice, moveBar } from './savesFolder'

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
  it('names where they went and the files left behind', () => {
    expect(movedNotice({ folder: 'D:/Saves', custom: true, files: 8, left: 0 })).toEqual({
      key: 'savesFolder.done',
      left: 0,
    })
    expect(movedNotice({ folder: 'C:/data/saves', custom: false, files: 8, left: 2 })).toEqual({
      key: 'savesFolder.doneHome',
      left: 2,
    })
  })
})
