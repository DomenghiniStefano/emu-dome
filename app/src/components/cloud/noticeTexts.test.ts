import { describe, expect, it, vi } from 'vitest'
import codes from '@/generated/error-codes.json'
import { i18n } from '@/i18n'
import type { Translate } from '@/i18n/typed'
import { noticeTexts, plainCloudCodes } from './noticeTexts'

// The message files only: no bridge.
vi.mock('@/emu', () => ({ emu: {} }))

describe('noticeTexts', () => {
  const t = ((key: string, values?: Record<string, unknown>) =>
    values ? i18n.global.t(key, values) : i18n.global.t(key)) as Translate

  it('keeps {title} for the backend to fill', () => {
    const texts = noticeTexts(t, codes)
    expect(texts.pushing).toContain('{title}')
    expect(texts.failed).toContain('{title}')
    expect(texts.retry.length).toBeGreaterThan(0)
  })

  it('gives the Drive errors that need no value their own text', () => {
    const plain = plainCloudCodes(codes)
    expect(plain).toContain('cloudOffline')
    expect(plain).toContain('cloudTimedOut')
    // A cause or a reason is a value the backend does not have here.
    expect(plain).not.toContain('cloudIndexReadFailed')
    expect(plain).not.toContain('cloudSignInFailed')
    expect(plain).not.toContain('saveFolderUnavailable')
    const texts = noticeTexts(t, codes)
    expect(Object.keys(texts.errors).sort()).toEqual([...plain].sort())
    for (const text of Object.values(texts.errors)) expect(text).not.toMatch(/[{}]/)
  })
})
