import { mount } from '@vue/test-utils'
import { defineComponent, nextTick, ref, type Ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ConsoleId, PointerArea, ScreenId, ScreenPlacement } from '@/emu'
import { NO_INSET } from '@/components/game/inset'
import type { Rect } from './touchLayout'
import { usePadRegions } from './usePadRegions'

const bridge = vi.hoisted(() => ({
  placements: vi.fn<(area: PointerArea) => Promise<{ placements: unknown[] }>>(),
  onChanged: vi.fn(() => Promise.resolve(() => {})),
}))
vi.mock('@/emu', () => ({
  emu: { screens: { placements: bridge.placements, onChanged: bridge.onChanged } },
}))
vi.mock('@/composables/useToasts', () => ({ useErrorSink: () => vi.fn() }))

function place(id: ScreenId, x: number, y: number, w: number, h: number): ScreenPlacement {
  return { id, src: { x: 0, y: 0, w: 1, h: 1 }, dst: { x, y, w, h }, rotation: 'none' }
}
const flush = async () => {
  await nextTick()
  await new Promise(r => setTimeout(r, 0))
}

function setup(console: ConsoleId, choices: { free: boolean; bottomScreen: boolean }) {
  const active = ref(true)
  let regions!: Ref<Rect[]>
  // A component, so the composable's lifecycle hooks have an instance to hang on.
  const wrapper = mount(
    defineComponent({
      setup() {
        regions = usePadRegions({
          console: () => console,
          videoMode: () => 'webview',
          area: () => ({ width: 360, height: 780, safe: { top: 38, left: 0, right: 0 } }),
          inset: () => ({ ...NO_INSET, bottom: 220, align: 'bottom' }),
          active: () => active.value,
          choices: () => choices,
        })
        return () => null
      },
    }),
  )
  return { regions, active, scope: { stop: () => wrapper.unmount() } }
}

describe('where the touchpad is', () => {
  let scope: { stop: () => void } | null = null
  beforeEach(() => {
    bridge.placements.mockReset()
  })
  afterEach(() => scope?.stop())

  it('is the free room above a GBA game, from the placements Rust composed in the room kept clear', async () => {
    bridge.placements.mockResolvedValue({ placements: [place('main', 0, 320, 360, 240)] })
    const s = setup('gba', { free: true, bottomScreen: false })
    scope = s.scope
    await flush()
    expect(s.regions.value).toEqual([{ left: 0, top: 38, right: 360, bottom: 320 }])
    const area = bridge.placements.mock.calls[0]?.[0]
    expect(area?.width).toBe(360)
    expect(area?.height).toBe(780)
    expect(area?.inset.bottom).toBeCloseTo(220 / 780, 5)
  })

  it('is the bottom screen of a DS game that asks for it', async () => {
    bridge.placements.mockResolvedValue({
      placements: [place('top', 0, 38, 360, 270), place('bottom', 0, 340, 360, 270)],
    })
    const s = setup('nds', { free: false, bottomScreen: true })
    scope = s.scope
    await flush()
    expect(s.regions.value).toEqual([{ left: 0, top: 340, right: 360, bottom: 610 }])
  })

  it('is the bottom screen of a 3DS game that asks for it, and never its free room', async () => {
    bridge.placements.mockResolvedValue({
      placements: [place('top', 0, 38, 360, 216), place('bottom', 20, 300, 320, 240)],
    })
    const s = setup('3ds', { free: true, bottomScreen: true })
    scope = s.scope
    await flush()
    expect(s.regions.value).toEqual([{ left: 20, top: 300, right: 340, bottom: 540 }])
  })

  it('asks Rust for nothing while nothing is chosen, and is empty', async () => {
    const s = setup('nds', { free: false, bottomScreen: false })
    scope = s.scope
    await flush()
    expect(bridge.placements).not.toHaveBeenCalled()
    expect(s.regions.value).toEqual([])
  })

  it('goes away when the controls do, and comes back with them', async () => {
    bridge.placements.mockResolvedValue({ placements: [place('main', 0, 320, 360, 240)] })
    const s = setup('gb', { free: true, bottomScreen: false })
    scope = s.scope
    await flush()
    expect(s.regions.value).toHaveLength(1)
    s.active.value = false
    await flush()
    expect(s.regions.value).toEqual([])
    s.active.value = true
    await flush()
    expect(s.regions.value).toHaveLength(1)
  })

  it('tries again shortly while the core has not drawn a frame', async () => {
    vi.useFakeTimers()
    try {
      bridge.placements
        .mockResolvedValueOnce({ placements: [] })
        .mockResolvedValue({ placements: [place('main', 0, 320, 360, 240)] })
      const s = setup('gba', { free: true, bottomScreen: false })
      scope = s.scope
      await vi.advanceTimersByTimeAsync(0)
      expect(s.regions.value).toEqual([])
      await vi.advanceTimersByTimeAsync(250)
      expect(s.regions.value).toHaveLength(1)
    } finally {
      vi.useRealTimers()
    }
  })
})
