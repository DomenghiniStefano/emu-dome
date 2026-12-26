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

// The preset's confirmation talks to Rust: here only whether it is shown.
vi.mock('@/components/settings/PresetConfirmDialog.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    default: defineComponent({
      props: { preset: { type: String, required: true } },
      emits: ['close', 'applied'],
      setup: props => () => h('div', { 'data-preset-confirm': props.preset }),
    }),
  }
})

let wrapper: ReturnType<typeof mount> | null = null
let toasts: Toasts
let overlays: boolean[] = []
beforeEach(() => {
  overlays = []
  i18n.global.locale.value = 'en'
  flow.slow = null
  flow.hint = false
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

async function hud(
  stats: { emuFps: number; targetFps: number } | null = null,
  speed: { kind: 'factor'; value: number } = ONE,
) {
  toasts = createToasts()
  const Root = defineComponent({
    setup() {
      provideToasts(toasts)
      return () =>
        h(GameHud, {
          speed,
          turboHeld: false,
          ffSpeed: ONE,
          paused: false,
          rewinding: false,
          fps: null,
          stats: stats && { speed: ONE, measuredSpeed: null, ...stats },
          menuOpen: false,
          mode: 'webview',
          inset: NO_INSET,
          touchTop: null,
          gameSize: { w: 240, h: 160 },
          gameId: 'gba:1234',
          onOverlay: (open: boolean) => overlays.push(open),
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

  it('a game with no free band around it: the speed is announced, not drawn', async () => {
    const w = await hud(null, { kind: 'factor', value: 4 })
    const speed = w.find('[data-slot="ed-hud-speed"]')
    expect(speed.text()).toContain('4')
    expect(speed.classes()).toContain('sr-only')
    expect(w.find('[data-slot="ed-hud"]').text()).not.toContain('4')
  })

  it('E12: the live frames per second as an indicator, and one Snackbar when it starts', async () => {
    const w = await hud({ emuFps: 41.2, targetFps: 59.7 })
    expect(toasts.list.value).toHaveLength(0)
    flow.slow = { fps: 40, target: 60 }
    await w.vm.$nextTick()
    expect(w.find('[data-slot="ed-hud"] [role="status"]').text()).toContain('41 FPS of 60')
    expect(toasts.list.value.map(t => t.text)).toEqual(['The game isn’t running at full speed'])
    flow.slow = null
    await w.vm.$nextTick()
    expect(w.find('[data-slot="ed-hud"] [role="status"]').text()).not.toContain('FPS of')
    expect(toasts.list.value).toHaveLength(1)
  })

  it('E12’s Snackbar is about the open game and offers the lightest preset, confirmed first', async () => {
    const w = await hud({ emuFps: 41.2, targetFps: 59.7 })
    flow.slow = { fps: 40, target: 60 }
    await w.vm.$nextTick()
    const toast = toasts.list.value[0]!
    expect(toast.game).toBe('gba:1234')
    expect(toast.action?.label).toBe('Lighten')
    expect(toast.action?.name).toBe('Lighten: apply “Maximum performance”')
    expect(w.find('[data-preset-confirm]').exists()).toBe(false)
    toast.action?.run()
    await w.vm.$nextTick()
    expect(w.find('[data-preset-confirm]').attributes('data-preset-confirm')).toBe('performance')
    expect(overlays).toEqual([true])
    w.unmount()
    wrapper = null
    // Gone with the game: the overlay is given back.
    expect(overlays).toEqual([true, false])
  })

  it('one Snackbar per slow episode', async () => {
    const w = await hud({ emuFps: 41.2, targetFps: 59.7 })
    flow.slow = { fps: 40, target: 60 }
    await w.vm.$nextTick()
    flow.slow = null
    await w.vm.$nextTick()
    flow.slow = { fps: 45, target: 60 }
    await w.vm.$nextTick()
    expect(toasts.list.value).toHaveLength(2)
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
