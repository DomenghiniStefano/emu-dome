import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { HOLD_TO_CANCEL_MS } from '@/lib/controls'
import { dispatchNav } from '@/nav'
import { useTestRun } from './useTestRun'

const bridge = vi.hoisted(() => ({ capture: vi.fn(async () => {}) }))
vi.mock('@/emu', () => ({ emu: { controls: { capture: bridge.capture } } }))

function setup() {
  const pad = ref(true)
  let run!: ReturnType<typeof useTestRun>
  const wrapper = mount(
    defineComponent({
      setup() {
        run = useTestRun({ pad: () => pad.value, back: () => 'south' })
        return () => h('div')
      },
    }),
  )
  return { run, pad, wrapper }
}

beforeEach(() => {
  vi.useRealTimers()
  bridge.capture.mockClear()
})

describe('useTestRun', () => {
  it('holds the pads while the test is on; Home gives them back', () => {
    const { run, wrapper } = setup()
    run.start()
    run.start()
    expect(bridge.capture.mock.calls).toEqual([[true]])
    expect(run.testing.value).toBe(true)
    dispatchNav('home')
    expect(run.testing.value).toBe(false)
    expect(bridge.capture.mock.calls).toEqual([[true], [false]])
    wrapper.unmount()
  })

  it('the back button held 1 s ends it, a shorter press does not', () => {
    vi.useFakeTimers()
    const { run, wrapper } = setup()
    run.start()
    run.onHeld(['south'])
    vi.advanceTimersByTime(HOLD_TO_CANCEL_MS - 100)
    run.onHeld([])
    vi.advanceTimersByTime(HOLD_TO_CANCEL_MS)
    expect(run.testing.value).toBe(true)
    run.onHeld(['south'])
    run.onHeld(['south', 'east'])
    vi.advanceTimersByTime(HOLD_TO_CANCEL_MS)
    expect(run.testing.value).toBe(false)
    wrapper.unmount()
  })

  it('never leaves the pads held: the controller gone, or the screen', async () => {
    const gone = setup()
    gone.run.start()
    gone.pad.value = false
    await nextTick()
    expect(bridge.capture.mock.calls).toEqual([[true], [false]])
    gone.run.start()
    expect(gone.run.testing.value).toBe(false)
    gone.wrapper.unmount()

    bridge.capture.mockClear()
    const left = setup()
    left.run.start()
    left.wrapper.unmount()
    expect(bridge.capture.mock.calls).toEqual([[true], [false]])
  })
})
