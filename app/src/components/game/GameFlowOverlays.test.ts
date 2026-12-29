import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import type { CloudProgress, GameInfo, LibraryGame } from '@/emu'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { cloud } from '@/components/cloud/cloudState'
import { flow } from './gameFlow'
import GameFlowOverlays from './GameFlowOverlays.vue'

vi.mock('@/emu', () => ({
  LAST_SLOT: 105,
  isAutoSlot: (s: number) => [0, 102, 103, 104, 105].includes(s),
  emu: { cloud: { skipPull: vi.fn() } },
}))

const minish = {
  id: 'gba:01',
  console: 'gba',
  title: 'The Minish Cap',
  colour: '#2a6',
  cover: 'none',
  coverUrl: null,
} as unknown as LibraryGame
const pulling = (done: number, total: number) =>
  ({ phase: 'pulling', game: 'gba:01', done, total }) as unknown as CloudProgress

let wrapper: ReturnType<typeof mount> | null = null
function show(game: GameInfo | null = null) {
  wrapper = mount(GameFlowOverlays, {
    props: { game },
    global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
  })
  return wrapper
}

beforeEach(() => {
  i18n.global.locale.value = 'en'
  Object.assign(flow, {
    launching: null,
    closing: null,
    closePhase: null,
    closeSteps: [],
    ending: false,
  })
  cloud.progress = null
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.useRealTimers()
})

describe('G01: the opening scene', () => {
  it('draws the quarters of the saves downloaded and keeps them once the pull is over', async () => {
    flow.launching = { title: minish.title, colour: minish.colour, game: minish }
    const w = show()
    expect(w.find('.ed-open').classes()).toEqual(['ed-open'])
    expect(w.find('.ed-launch__console').text()).toBe(i18n.global.t('console.gba'))
    cloud.progress = pulling(30, 100)
    await nextTick()
    expect(w.find('.ed-open').classes()).toContain('is-p25')
    cloud.progress = pulling(100, 100)
    await nextTick()
    expect(w.find('.ed-open').classes()).toContain('is-p100')
    // The pull over: the scene does not compose again from nothing.
    cloud.progress = null
    await nextTick()
    expect(w.find('.ed-open').classes()).toContain('is-p100')
    expect(w.text()).toContain(i18n.global.t('flow.starting'))
  })

  it('a pull that only checks Drive (nothing to bring) leaves the scene composing itself', async () => {
    flow.launching = { title: minish.title, colour: minish.colour, game: minish }
    const w = show()
    cloud.progress = pulling(0, 0)
    await nextTick()
    cloud.progress = null
    await nextTick()
    expect(w.find('.ed-open').classes()).toEqual(['ed-open'])
  })

  it('«Pronto» once the game is ready, the scene diving only after its gate', async () => {
    vi.useFakeTimers()
    flow.launching = { title: minish.title, colour: null, game: null }
    const w = show()
    // A file: no console line.
    expect(w.find('.ed-launch__console').exists()).toBe(false)
    flow.launching.ready = true
    await nextTick()
    expect(w.text()).toContain(i18n.global.t('flow.ready'))
    expect(w.find('.ed-open').classes()).not.toContain('is-ready')
    vi.advanceTimersByTime(2100)
    await nextTick()
    expect(w.find('.ed-open').classes()).toContain('is-ready')
  })
})

describe('G14: the closing scene', () => {
  it('follows the close flow: the slot step, then «Saved» with the party', async () => {
    flow.closing = { title: 'Minish', saved: 'auto', game: minish }
    const w = show()
    expect(w.find('.ed-close').classes()).toContain('is-step1')
    expect(w.text()).toContain(i18n.global.t('flow.stepAuto'))
    flow.closePhase = 'timeout'
    await nextTick()
    expect(w.find('.ed-close').classes()).toContain('is-slow')
    flow.closePhase = 'saved'
    await nextTick()
    expect(w.find('.ed-close').classes()).toContain('is-done')
    expect(w.text()).toContain(i18n.global.t('closing.saved'))
  })

  it('names the write running and counts it out of the two («1 of 2», «2 of 2»)', async () => {
    flow.closing = { title: 'Minish', saved: 'auto', game: minish }
    const w = show()
    flow.closeSteps = ['gameSave']
    await nextTick()
    expect(w.text()).toContain(i18n.global.t('flow.stepInGame'))
    expect(w.text()).toContain(i18n.global.t('flow.stepCount', { n: 1, total: 2 }))
    flow.closeSteps = ['gameSave', 'autoSave']
    await nextTick()
    expect(w.text()).toContain(i18n.global.t('flow.stepAuto'))
    expect(w.text()).toContain(i18n.global.t('flow.stepCount', { n: 2, total: 2 }))
  })

  it('only the game save to write: the game save step; nothing written: no step, no «Saved»', async () => {
    flow.closing = { title: 'Minish', saved: null, game: null }
    const w = show()
    expect(w.find('.ed-close').classes()).toContain('is-step2')
    flow.closing = { title: 'Minish', saved: 'nothing', game: null }
    flow.closePhase = 'saved'
    await nextTick()
    expect(w.find('.ed-close').classes()).toContain('is-step2')
    expect(w.find('[data-slot="ed-progress"]').exists()).toBe(false)
  })

  it('the app closing with a game open shows the same scene (no Snackbar), named by the game', async () => {
    const game = { title: 'Kirby', autosaveOnExit: false } as GameInfo
    const w = show(game)
    expect(w.find('.ed-close').exists()).toBe(false)
    flow.ending = true
    flow.closePhase = 'saving'
    await nextTick()
    expect(w.find('.ed-close').classes()).toContain('is-step2')
    expect(w.find('h1').text()).toBe(i18n.global.t('flow.closing', { title: 'Kirby' }))
  })

  it('the app closing takes the open game’s cover back', async () => {
    const game = { title: 'Minish', autosaveOnExit: true } as GameInfo
    wrapper = mount(GameFlowOverlays, {
      props: { game, playing: minish },
      global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
    })
    flow.ending = true
    flow.closePhase = 'saving'
    await nextTick()
    const scene = wrapper.find('[data-hero="center"]')
    expect(scene.attributes('style')).toContain(minish.colour)
    expect(wrapper.find('.ed-close').classes()).toContain('is-step1')
  })

  it('the app closing during the opening scene: G14 names the game G01 opens, over it', async () => {
    flow.launching = { title: minish.title, colour: minish.colour, game: minish, ready: true }
    const w = show()
    flow.ending = true
    flow.closePhase = 'saving'
    await nextTick()
    // Never shown, held by Rust: the game save only, no automatic slot.
    expect(w.find('.ed-close').classes()).toContain('is-step2')
    expect(w.find('[data-hero="center"] h1').text()).toBe(
      i18n.global.t('flow.closing', { title: minish.title }),
    )
    expect(w.text()).not.toContain(i18n.global.t('flow.stepAuto'))
    // G14 comes after G01 in the page: on top of it on the same layer.
    const html = w.html()
    expect(html.indexOf('ed-close')).toBeGreaterThan(html.indexOf('ed-open'))
  })
})
