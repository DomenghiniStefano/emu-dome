// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { ScreenStatus } from '@/emu'
import { shownScreens } from './shownScreens'

const status = (over: Partial<ScreenStatus>): ScreenStatus => ({
  dualScreen: true,
  layout: 'vertical',
  cycle: ['vertical', 'side'],
  swapped: false,
  swapHold: false,
  hasCustom: false,
  lidSupported: true,
  lidClosed: false,
  phonePlacement: false,
  ...over,
})

describe('shownScreens (Trello #163: the lid shown as asked until Rust answers)', () => {
  it('shows the status as Rust has it when nothing is asked', () => {
    const s = status({ lidClosed: true })
    expect(shownScreens(s, null)).toBe(s)
  })

  it('shows the lid where the user asked it to go, the rest of the status unchanged', () => {
    const s = status({ lidClosed: false, swapped: true })
    expect(shownScreens(s, true)).toEqual({ ...s, lidClosed: true })
    expect(shownScreens(status({ lidClosed: true }), false)?.lidClosed).toBe(false)
  })

  it('shows nothing while there is no status yet', () => {
    expect(shownScreens(null, true)).toBeNull()
  })
})
