import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { createToasts, provideToasts, type Toasts } from '@/composables/useToasts'
import SlowBanner from '@/components/quick-menu/SlowBanner.vue'
import { flow } from './gameFlow'
import GameHud from './GameHud.vue'
import { NO_INSET } from './inset'
import { slowConfirm } from './slowApply'

vi.mock('@/emu', () => ({
  emu: {
    screens: {
      placements: () => Promise.resolve({ frameWidth: 240, frameHeight: 160, placements: [] }),
      onChanged: () => Promise.resolve(() => {}),
    },
  },
}))
// The preset's plan is Rust's: one change to confirm, so «Apply» is there.
vi.mock('@/components/settings/usePresetConfirm', async () => {
  const { ref } = await import('vue')
  return {
    usePresetConfirm: () => ({
      rows: ref([{ key: 'video.filter', text: 'Pixel smoothing: Light → None' }]),
      busy: ref(false),
      apply: () => {},
    }),
  }
})

const ONE = { kind: 'factor', value: 1 } as const

let wrapper: ReturnType<typeof mount> | null = null
let toasts: Toasts
const overlays = ref<boolean[]>([])
const menu = ref(true)
beforeEach(() => {
  overlays.value = []
  menu.value = true
  i18n.global.locale.value = 'en'
  flow.slow = null
  slowConfirm.value = false
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

/** The HUD in game, and the quick menu's Banner beside it when `banner`. */
async function mountHud(banner: boolean) {
  toasts = createToasts()
  const Root = defineComponent({
    setup() {
      provideToasts(toasts)
      return () => [
        h(GameHud, {
          speed: ONE,
          turboHeld: false,
          ffSpeed: ONE,
          paused: false,
          rewinding: false,
          fps: null,
          stats: null,
          menuOpen: banner && menu.value,
          mode: 'webview',
          inset: NO_INSET,
          touchTop: null,
          gameSize: { w: 240, h: 160 },
          gameId: 'gba:1234',
          onOverlay: (open: boolean) => overlays.value.push(open),
        }),
        // The menu's panel around it, its first focus after it (as QuickMenu: while E12 lasts).
        banner
          ? h('div', { 'data-slot': 'ed-qm' }, [
              flow.slow ? h(SlowBanner, { phone: false }) : null,
              h('button', { 'data-nav-initial': '' }, 'Resume'),
            ])
          : null,
      ]
    },
  })
  wrapper = mount(Root, {
    global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
    attachTo: document.body,
  })
  await settle()
  return wrapper
}
const settle = () => new Promise(r => setTimeout(r, 0))
const dialog = () => document.querySelector('[data-slot="ed-dialog"]')
const focusedText = () => document.activeElement?.textContent?.trim()

describe('E12’s preset confirmation', () => {
  it('opened from the Snackbar takes the focus on «Apply»', async () => {
    await mountHud(false)
    flow.slow = { fps: 40, target: 60 }
    await settle()
    toasts.list.value[0]!.action!.run()
    await settle()
    await settle()
    expect(dialog()?.textContent).toContain('Maximum performance')
    expect(focusedText()).toBe('Apply')
    expect(overlays.value).toEqual([true])
  })

  it('opened from the quick menu’s Banner: the same confirmation, the focus on «Apply», back on the Banner after', async () => {
    flow.slow = { fps: 40, target: 60 }
    const w = await mountHud(true)
    const action = w.find('[data-slot="ed-banner"] button')
    expect(action.text()).toBe('Apply “Maximum performance”')
    ;(action.element as HTMLElement).focus()
    await action.trigger('click')
    await settle()
    await settle()
    expect(dialog()?.textContent).toContain('Maximum performance')
    expect(focusedText()).toBe('Apply')
    expect(overlays.value).toEqual([true])
    const cancel = [...dialog()!.querySelectorAll('button')].find(
      b => b.textContent?.trim() === 'Cancel',
    )!
    cancel.click()
    await settle()
    await settle()
    expect(dialog()).toBeNull()
    expect(overlays.value).toEqual([true, false])
    expect(document.activeElement).toBe(action.element)
  })

  it('E12 ending while it is open: once it closes, the menu’s first focus has the focus', async () => {
    flow.slow = { fps: 40, target: 60 }
    const w = await mountHud(true)
    const action = w.find('[data-slot="ed-banner"] button')
    ;(action.element as HTMLElement).focus()
    await action.trigger('click')
    await settle()
    await settle()
    flow.slow = null
    await settle()
    expect(document.querySelector('[data-slot="ed-banner"]')).toBeNull()
    slowConfirm.value = false
    await settle()
    await settle()
    await settle()
    expect(dialog()).toBeNull()
    expect(focusedText()).toBe('Resume')
  })

  it('closes when the quick menu closes under it (Home), so the game never runs behind it', async () => {
    flow.slow = { fps: 40, target: 60 }
    const w = await mountHud(true)
    await w.find('[data-slot="ed-banner"] button').trigger('click')
    await settle()
    expect(dialog()).not.toBeNull()
    menu.value = false
    await settle()
    await settle()
    expect(dialog()).toBeNull()
    expect(slowConfirm.value).toBe(false)
    expect(overlays.value).toEqual([true, false])
  })
})
