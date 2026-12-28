import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import GameClose from './GameClose.vue'
import GameOpen from './GameOpen.vue'
import { CloseState, DIVE_MS, OpenState, READY_AFTER_MS } from './variants'

const scene = (w: { element: Element }) => w.element.querySelector('.ed-open')!

describe('GameOpen', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    delete document.documentElement.dataset.motion
  })

  it('writes the package scene, the cover in the art, the title naming the section', () => {
    const w = mount(GameOpen, {
      props: { title: 'Pocket Quest', consoleName: 'Game Boy Advance', src: 'a.png' },
      slots: { cover: () => h('span', { 'data-slot': 'ed-cover' }) },
    })
    const root = w.element as HTMLElement
    expect(root.className).toBe('ed-launch ed-launch--domi')
    expect(root.firstElementChild).toBe(scene(w))
    expect(scene(w).getAttribute('aria-hidden')).toBe('true')
    expect(scene(w).querySelectorAll('.ed-open__px > i')).toHaveLength(80)
    expect(scene(w).querySelector('.ed-open__px > i')?.getAttribute('style')).toContain('--t: 370')
    expect(scene(w).querySelector(':scope > .ed-domi .ed-domi__beam')).not.toBeNull()
    expect(scene(w).querySelector('.ed-open__art > [data-slot=ed-cover]')).not.toBeNull()
    expect((scene(w) as HTMLElement).style.getPropertyValue('--ed-open-img')).toBe('url("a.png")')
    const title = root.querySelector('h1')!
    expect(root.getAttribute('aria-labelledby')).toBe(title.id)
    w.unmount()
  })

  it('is-ready never before 2.1 s from the mount, then dived after the dive', async () => {
    const w = mount(GameOpen, { props: { title: 'X', consoleName: 'GBA', state: OpenState.P50 } })
    await w.setProps({ state: OpenState.Ready })
    expect(scene(w).classList.contains('is-p50')).toBe(true)
    expect(scene(w).classList.contains('is-ready')).toBe(false)
    vi.advanceTimersByTime(READY_AFTER_MS - 1)
    await nextTick()
    expect(scene(w).classList.contains('is-ready')).toBe(false)
    vi.advanceTimersByTime(1)
    await nextTick()
    expect(scene(w).classList.contains('is-ready')).toBe(true)
    expect(w.emitted('dived')).toBeUndefined()
    vi.advanceTimersByTime(DIVE_MS)
    expect(w.emitted('dived')).toHaveLength(1)
    w.unmount()
  })

  it('ready after the gate: at once; with reduced motion the dive is skipped', async () => {
    document.documentElement.dataset.motion = 'reduce'
    const w = mount(GameOpen, { props: { title: 'X', consoleName: 'GBA' } })
    vi.advanceTimersByTime(READY_AFTER_MS + 500)
    await w.setProps({ state: OpenState.Ready })
    expect(scene(w).classList.contains('is-ready')).toBe(true)
    vi.advanceTimersByTime(0)
    expect(w.emitted('dived')).toHaveLength(1)
    w.unmount()
  })

  it('a state that leaves Ready during the dive cancels it: no dived', async () => {
    const w = mount(GameOpen, { props: { title: 'X', consoleName: 'GBA', state: OpenState.P50 } })
    vi.advanceTimersByTime(READY_AFTER_MS)
    await w.setProps({ state: OpenState.Ready })
    vi.advanceTimersByTime(DIVE_MS - 1)
    await w.setProps({ state: OpenState.P75 })
    vi.advanceTimersByTime(DIVE_MS)
    expect(w.emitted('dived')).toBeUndefined()
    w.unmount()
  })

  it('unmounted before the gate: nothing fires', async () => {
    const w = mount(GameOpen, { props: { title: 'X', consoleName: 'GBA', state: OpenState.Ready } })
    expect(scene(w).className).toBe('ed-open')
    w.unmount()
    vi.advanceTimersByTime(READY_AFTER_MS + DIVE_MS)
    expect(w.emitted('dived')).toBeUndefined()
  })
})

describe('GameClose', () => {
  it('follows the given state, its 80 pixels and the mascot as the package writes them', async () => {
    const w = mount(GameClose, { props: { src: 'a.png' } })
    const root = w.element as HTMLElement
    expect(root.className).toBe('ed-close is-step1')
    expect(root.getAttribute('aria-hidden')).toBe('true')
    expect(root.querySelectorAll('.ed-close__px > i[data-g]')).toHaveLength(80)
    expect(root.querySelector('.ed-close__mascot > .ed-close__eyes')).not.toBeNull()
    for (const s of [CloseState.Step2, CloseState.Slow, CloseState.Done, CloseState.Error]) {
      await w.setProps({ state: s, still: true })
      expect(root.className).toBe(`ed-close is-${s} is-still`)
    }
    w.unmount()
  })
})
