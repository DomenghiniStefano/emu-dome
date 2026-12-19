// G04 sends one choice, once: «Tieni entrambe» (the old G04's third choice, back as a Low action)
// asks Drive for `both` exactly once however often it is pressed, and while it runs the two
// «Tieni questa» wait; the dialog keeps its × (no look changing mid-press) but does not close.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { i18n } from '@/i18n'
import { track, useNavHarness } from '@/design-system/components/navHarness'
import type { CloudGameConflict, CloudStatus } from '@/emu'
import CloudConflictDialog from './CloudConflictDialog.vue'

const bridge = vi.hoisted(() => ({ resolve: vi.fn(), drop: vi.fn() }))
vi.mock('@/emu', () => ({ emu: { cloud: { resolve: bridge.resolve } } }))
vi.mock('./cloudState', () => ({
  applyStatus: vi.fn(),
  dropConflict: bridge.drop,
  failCloud: vi.fn(),
}))

useNavHarness()

const conflict = {
  id: 'gba:01',
  title: 'Dual Screen Tales',
  local: { modified: 2, playTime: 60, size: 10, device: null },
  remote: { modified: 1, playTime: null, size: 12, device: 'Pixel' },
} as unknown as CloudGameConflict

const settle = async () => {
  for (let i = 0; i < 6; i++) await nextTick()
}
const buttons = () => [...document.querySelectorAll<HTMLButtonElement>('button')]
const byText = (text: string) => buttons().find(b => b.textContent?.trim() === text)

afterEach(() => {
  bridge.resolve.mockReset()
  bridge.drop.mockReset()
})

describe('CloudConflictDialog', () => {
  it('«Tieni entrambe» sends `both` exactly once, the sides waiting meanwhile', async () => {
    let answer: (s: CloudStatus) => void = () => undefined
    bridge.resolve.mockReturnValue(new Promise<CloudStatus>(r => (answer = r)))
    track(
      mount(CloudConflictDialog, {
        props: { conflict },
        attachTo: document.body,
        global: { plugins: [i18n] },
      }),
    )
    await settle()
    const both = byText('Keep both')
    expect(both).toBeDefined()
    both?.click()
    await settle()
    both?.click()
    byText('Keep this one')?.click()
    await settle()
    expect(bridge.resolve).toHaveBeenCalledTimes(1)
    expect(bridge.resolve).toHaveBeenCalledWith('gba:01', 'both')
    // Escape while it runs does not put the question off.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await settle()
    expect(bridge.drop).not.toHaveBeenCalled()
    answer({} as CloudStatus)
    await settle()
    expect(bridge.drop).toHaveBeenCalledWith('gba:01')
  })
})
