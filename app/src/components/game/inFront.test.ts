import { afterEach, describe, expect, it, vi } from 'vitest'
import { flow } from './gameFlow'
import { inFront, untilInFront } from './inFront'

afterEach(() => {
  vi.restoreAllMocks()
  flow.ending = false
})

describe('untilInFront', () => {
  it('waits while EmuDome is not in front and ends when the page has the focus again', async () => {
    const focus = vi.spyOn(document, 'hasFocus').mockReturnValue(false)
    expect(inFront()).toBe(false)
    let done = false
    const waiting = untilInFront().then(() => (done = true))
    window.dispatchEvent(new Event('focus'))
    await Promise.resolve()
    expect(done).toBe(false)
    focus.mockReturnValue(true)
    window.dispatchEvent(new Event('focus'))
    await waiting
    expect(done).toBe(true)
  })

  it('ends when a close starts meanwhile: nothing is waited for then', async () => {
    vi.spyOn(document, 'hasFocus').mockReturnValue(false)
    const waiting = untilInFront()
    flow.ending = true
    await waiting
  })
})
