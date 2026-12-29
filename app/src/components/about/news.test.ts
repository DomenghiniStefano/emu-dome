// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { ReleaseNotes } from '@/emu'
import { isInstalled, newsLines } from './news'

const notes: ReleaseNotes = { version: '0.0.15', en: ['Fixed'], it: ['Corretto'] }

describe('news', () => {
  it('shows Italian to Italian and English to every other language', () => {
    expect(newsLines(notes, 'it')).toEqual(['Corretto'])
    expect(newsLines(notes, 'en')).toEqual(['Fixed'])
    expect(newsLines(notes, 'de')).toEqual(['Fixed'])
  })

  it('marks the version that runs', () => {
    expect(isInstalled(notes, '0.0.15')).toBe(true)
    expect(isInstalled(notes, '0.0.14')).toBe(false)
  })
})
