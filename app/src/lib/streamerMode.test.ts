// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { redactErrorParams, redactPath, shownFolder, shownPath } from './streamerMode'

describe('redactPath', () => {
  it('keeps the file name of a Windows or Unix path', () => {
    expect(redactPath('C:\\Users\\stefa\\Games\\Zelda.gba')).toBe('Zelda.gba')
    expect(redactPath('/home/me/roms/Zelda.gba')).toBe('Zelda.gba')
  })
  it('gives the last folder of a path ending in a separator', () => {
    expect(redactPath('E:/Giochi/GBA/')).toBe('GBA')
  })
  it('reads a document URI by its decoded last part', () => {
    expect(
      redactPath(
        'content://com.android.externalstorage.documents/document/primary%3AROMs%2Fgame.gba',
      ),
    ).toBe('game.gba')
  })
  it('leaves a plain name and an undecodable one alone', () => {
    expect(redactPath('Zelda.gba')).toBe('Zelda.gba')
    expect(redactPath('100%.gba')).toBe('100%.gba')
    expect(redactPath('')).toBe('')
  })
})

describe('shown helpers', () => {
  it('change nothing when streamer mode is off', () => {
    expect(shownPath('C:\\a\\b.gba', false)).toBe('C:\\a\\b.gba')
    expect(shownFolder('E:/Giochi', 'Chosen folder', false)).toBe('E:/Giochi')
  })
  it('hide the place when it is on', () => {
    expect(shownPath('C:\\a\\b.gba', true)).toBe('b.gba')
    expect(shownFolder('E:/Giochi', 'Chosen folder', true)).toBe('Chosen folder')
  })
})

describe('redactErrorParams', () => {
  const params = { path: 'E:/Giochi', folder: 'D:/x/y', file: 'D:/x/core.dll', length: 300 }
  it('returns the parameters as they are when off', () => {
    expect(redactErrorParams(params, 'Chosen folder', false)).toBe(params)
  })
  it('hides paths and folders, shortens files, keeps the rest', () => {
    expect(redactErrorParams(params, 'Chosen folder', true)).toEqual({
      path: 'Chosen folder',
      folder: 'Chosen folder',
      file: 'core.dll',
      length: 300,
    })
  })
})
