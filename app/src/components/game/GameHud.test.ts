import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { createToasts, provideToasts, type Toasts } from '@/composables/useToasts'
import { flow } from './gameFlow'
import GameHud from './GameHud.vue'
import { NO_INSET } from './inset'

vi.mock('@/emu', () => ({
  emu: {
    screens: {
      placements: () =>
        Promise.resolve({
          frameWidth: 240,
          frameHeight: 160,
          placements: [{ id: 'main', src: {}, dst: { x: 40, y: 0, w: 1200, h: 800 } }],
        }),
      onChanged: () => Promise.resolve(() => {}),
    },
  },
}))

const ONE = { kind: 'factor', value: 1 } as const

let wrapper: ReturnType<typeof mount> | null = null
let toasts: Toasts
beforeEach(() => {
  i18n.global.locale.value = 'en'
  flow.slow = null
  flow.hint = false
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

async function hud(stats: { emuFps: number; targetFps: number } | null = null) {
  toasts = createToasts()
  const Root = defineComponent({
    setup() {
      provideToasts(toasts)
      return () =>
        h(GameHud, {
          speed: ONE,
          turboHeld: false,
          ffSpeed: ONE,
          paused: false,
          rewinding: false,
          fps: null,
          stats: stats && { speed: ONE, measuredSpeed: null, ...stats },
          menuOpen: false,
          mode: 'webview',
          inset: NO_INSET,
          gameSize: { w: 240, h: 160 },
        })
    },
  })
  wrapper = mount(Root, {
    global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
  })
  await new Promise(r => setTimeout(r, 0))
  return wrapper
}

describe('GameHud', () => {
  it('the indicators sit on the game’s rectangle; the layer, and the hint, on the window', async () => {
    const w = await hud()
    const box = w.find('[data-slot="ed-hud"]').element.parentElement!
    expect(box.style.left).toBe('40px')
    expect(box.style.width).toBe('1200px')
    expect((w.find('[data-slot="ed-hud-layer"]').element as HTMLElement).style.left).toBe('')
  })

  it('E12: the live frames per second as an indicator, and one Snackbar when it starts', async () => {
    const w = await hud({ emuFps: 41.2, targetFps: 59.7 })
    expect(toasts.list.value).toHaveLength(0)
    flow.slow = { fps: 40, target: 60 }
    await w.vm.$nextTick()
    expect(w.find('[role="status"]').text()).toContain('41 FPS of 60')
    expect(toasts.list.value.map(t => t.text)).toEqual(['The game isn’t running at full speed'])
    flow.slow = null
    await w.vm.$nextTick()
    expect(w.find('[role="status"]').text()).not.toContain('FPS of')
    expect(toasts.list.value).toHaveLength(1)
  })

  it('already slow when it mounts: no Snackbar (only a change says it)', async () => {
    flow.slow = { fps: 40, target: 60 }
    await hud()
    expect(toasts.list.value).toHaveLength(0)
  })

  it('G06: the hint names Esc and Home on a computer while the flow asks for it', async () => {
    const w = await hud()
    expect(w.find('[aria-live="polite"]').text()).toBe('')
    flow.hint = true
    await w.vm.$nextTick()
    expect(w.findAll('[aria-live="polite"] kbd').map(k => k.text())).toEqual(['Esc', 'Home'])
  })
})
