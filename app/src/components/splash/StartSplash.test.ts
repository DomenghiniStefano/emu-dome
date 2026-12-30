import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { WAKE_MS } from '@/design-system/brand/domiWake'
import { splashGone } from '@/lib/theme'
import StartSplash from './StartSplash.vue'

vi.mock('@/lib/theme', () => ({ splashGone: vi.fn() }))

const shown = () => document.querySelector('[data-slot="ed-splash"]') !== null

beforeEach(() => {
  vi.useFakeTimers({
    toFake: [
      'setTimeout',
      'clearTimeout',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'performance',
    ],
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.mocked(splashGone).mockClear()
  document.body.replaceChildren()
})

const start = (props = { ready: false, cut: false }) =>
  mount(StartSplash, { props, attachTo: document.body })

describe('StartSplash', () => {
  it('stays until Domì is awake and the app ready, both', async () => {
    const w = start()
    vi.advanceTimersByTime(WAKE_MS + 100)
    await nextTick()
    expect(shown()).toBe(true) // awake, the app not ready
    await w.setProps({ ready: true })
    expect(shown()).toBe(false)
  })

  it('waits for Domì when the app is ready first', async () => {
    start({ ready: true, cut: false })
    vi.advanceTimersByTime(WAKE_MS - 100)
    await nextTick()
    expect(shown()).toBe(true)
    vi.advanceTimersByTime(200)
    await nextTick()
    expect(shown()).toBe(false)
  })

  it('leaves at once for a game starting, and does not come back', async () => {
    const w = start()
    await w.setProps({ cut: true })
    expect(shown()).toBe(false)
    await w.setProps({ cut: false })
    expect(shown()).toBe(false)
  })

  it("hands the system bars to the theme's ground once gone, not before", async () => {
    // The real Transition (test-utils stubs it): the bars change once the fade has ended.
    const w = mount(StartSplash, {
      props: { ready: false, cut: false },
      attachTo: document.body,
      global: { stubs: { transition: false } },
    })
    await w.setProps({ cut: true })
    expect(splashGone).not.toHaveBeenCalled()
    vi.advanceTimersByTime(100)
    await nextTick()
    expect(splashGone).toHaveBeenCalledOnce()
  })
})
