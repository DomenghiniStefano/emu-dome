// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useFirstRunSteps } from './useFirstRunSteps'

const bridge = vi.hoisted(() => ({ done: vi.fn() }))
vi.mock('@/emu', () => ({ emu: { firstRun: { done: bridge.done } } }))

function setup(games = true) {
  const on = { error: vi.fn(), done: vi.fn() }
  return { steps: useFirstRunSteps(() => games, on), ...on }
}

beforeEach(() => {
  vi.clearAllMocks()
  bridge.done.mockResolvedValue(undefined)
})

describe('useFirstRunSteps', () => {
  it('starts on the welcome; back there stays there', () => {
    const { steps } = setup()
    steps.back()
    expect(steps.step.value).toBe('welcome')
  })

  it('«Salta la presentazione» lands on step 1, and back from there is «In gioco»', () => {
    const { steps } = setup()
    steps.next()
    steps.skipShow()
    expect(steps.step.value).toBe('folders')
    steps.back()
    expect(steps.step.value).toBe('play')
  })

  it('without games the controller step goes on to «Tutto pronto»', () => {
    const { steps } = setup(false)
    steps.skipShow()
    steps.next()
    steps.next()
    expect(steps.step.value).toBe('ready')
  })

  it('past «Tutto pronto» marks the first run done once, then closes it', async () => {
    const { steps, done } = setup()
    steps.skipShow()
    for (let i = 0; i < 3; i++) steps.next()
    expect(steps.step.value).toBe('ready')
    steps.next()
    steps.next()
    await vi.waitFor(() => expect(done).toHaveBeenCalledOnce())
    expect(bridge.done).toHaveBeenCalledOnce()
  })

  it('closes the first run even when marking it done fails, and reports the failure', async () => {
    const { steps, done, error } = setup()
    bridge.done.mockRejectedValueOnce({ code: 'io' })
    void steps.finish()
    await vi.waitFor(() => expect(done).toHaveBeenCalledOnce())
    expect(error).toHaveBeenCalledWith({ code: 'io' })
  })
})
