import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import type { Button, GameInfo } from '@/emu'
import { keymap } from '@/lib/keymap'
import { keyRoute, type KeyContext } from './keyRoute'
import { useGameKeys } from './useGameKeys'
import type { GameSession } from './useGameSession'

const bridge = vi.hoisted(() => ({
  key: vi.fn(async () => {}),
  windowFocus: vi.fn<(focused: boolean) => Promise<void>>(async () => {}),
  bindings: vi.fn(),
  dispatchNav: vi.fn(),
}))
vi.mock('@/emu', () => ({
  emu: {
    key: bridge.key,
    windowFocus: bridge.windowFocus,
    controls: { bindings: bridge.bindings },
  },
}))
vi.mock('@/nav', async importOriginal => ({
  ...(await importOriginal<typeof import('@/nav')>()),
  dispatchNav: bridge.dispatchNav,
}))

const flush = () => new Promise(r => setTimeout(r, 0))
const A = 'a' as Button

describe('keyRoute', () => {
  const playing: KeyContext = { inGame: true, menuOpen: false }
  const map = { KeyX: A }
  const route = (code: string, pressed = true, repeat = false, ctx: Partial<KeyContext> = {}) =>
    keyRoute(code, pressed, repeat, { ...playing, ...ctx }, map)

  it('Esc opens the quick menu, and in the menu goes one level up; its release does nothing', () => {
    expect(route('Escape')).toEqual({ kind: 'openMenu' })
    expect(route('Escape', true, false, { inGame: false })).toEqual({ kind: 'openMenu' })
    expect(route('Escape', true, false, { menuOpen: true })).toEqual({ kind: 'back' })
    expect(route('Escape', false, false, { menuOpen: true })).toEqual({ kind: 'none' })
    expect(route('Escape', false)).toEqual({ kind: 'none' })
  })

  it('F11 is always taken; it toggles on a first press only', () => {
    expect(route('F11')).toEqual({ kind: 'fullscreen', toggle: true })
    expect(route('F11', true, true)).toEqual({ kind: 'fullscreen', toggle: false })
    expect(route('F11', false)).toEqual({ kind: 'fullscreen', toggle: false })
    expect(route('F11', true, false, { menuOpen: true })).toEqual({
      kind: 'fullscreen',
      toggle: true,
    })
  })

  it('F10 is always taken; it toggles the key table on a first press in game, menu closed', () => {
    expect(route('F10')).toEqual({ kind: 'keyTable', toggle: true })
    expect(route('F10', true, true)).toEqual({ kind: 'keyTable', toggle: false })
    expect(route('F10', false)).toEqual({ kind: 'keyTable', toggle: false })
    expect(route('F10', true, false, { menuOpen: true })).toEqual({
      kind: 'keyTable',
      toggle: false,
    })
    expect(route('F10', true, false, { inGame: false })).toEqual({
      kind: 'keyTable',
      toggle: false,
    })
  })

  it('F8 is always taken; it toggles the input display on a first press in game, menu closed', () => {
    expect(route('F8')).toEqual({ kind: 'inputDisplay', toggle: true })
    expect(route('F8', true, true)).toEqual({ kind: 'inputDisplay', toggle: false })
    expect(route('F8', false)).toEqual({ kind: 'inputDisplay', toggle: false })
    expect(route('F8', true, false, { menuOpen: true })).toEqual({
      kind: 'inputDisplay',
      toggle: false,
    })
    expect(route('F8', true, false, { inGame: false })).toEqual({
      kind: 'inputDisplay',
      toggle: false,
    })
  })

  it('outside the game and in the menu, a pressed key is focus navigation, never Rust’s', () => {
    expect(route('ArrowUp', true, false, { inGame: false })).toEqual({ kind: 'nav' })
    expect(route('KeyX', true, false, { menuOpen: true })).toEqual({ kind: 'nav' })
    expect(route('F1', true, false, { menuOpen: true })).toEqual({ kind: 'nav' })
    expect(route('ArrowUp', false, false, { inGame: false })).toEqual({ kind: 'none' })
    expect(route('KeyX', false, false, { inGame: false })).toEqual({ kind: 'none' })
  })

  it('a key Rust takes, let go in the menu, still reaches it (#74); others do not', () => {
    expect(route('KeyX', false, false, { menuOpen: true })).toEqual({
      kind: 'rust',
      prevent: false,
    })
    expect(route('Backspace', false, false, { menuOpen: true })).toEqual({
      kind: 'rust',
      prevent: false,
    })
    expect(route('KeyQ', false, false, { menuOpen: true })).toEqual({ kind: 'none' })
  })

  it('in game the shortcuts and the game’s keys go to Rust with their repeats; others nowhere', () => {
    expect(route('F1')).toEqual({ kind: 'rust', prevent: true })
    expect(route('Tab', false)).toEqual({ kind: 'rust', prevent: true })
    expect(route('KeyX')).toEqual({ kind: 'rust', prevent: true })
    expect(route('KeyX', true, true)).toEqual({ kind: 'rust', prevent: true })
    expect(route('KeyQ')).toEqual({ kind: 'none' })
  })
})

function setup(opts: { inGame?: boolean } = {}) {
  const actions = { toggleKeyTable: vi.fn(), toggleInputDisplay: vi.fn() }
  const session = {
    game: ref<GameInfo | null>(opts.inGame === false ? null : ({ title: 'MINISH' } as GameInfo)),
    menuOpen: ref(false),
    overlayOpen: ref(false),
    setMenu: vi.fn(async () => {}),
    toggleFullscreen: vi.fn(async () => {}),
  }
  const wrapper = mount(
    defineComponent({
      setup() {
        useGameKeys(session as unknown as GameSession, actions).listen()
        return () => h('div')
      },
    }),
  )
  return { session, wrapper, actions }
}

function key(type: 'keydown' | 'keyup', code: string, repeat = false) {
  const e = new KeyboardEvent(type, { code, repeat, cancelable: true })
  window.dispatchEvent(e)
  return e
}
const press = (code: string, repeat = false) => key('keydown', code, repeat)
const release = (code: string) => key('keyup', code)

beforeEach(() => {
  vi.clearAllMocks()
  keymap.value = {}
  bridge.bindings.mockResolvedValue({ remap: [{ button: 'a', source: 'KeyX' }] })
})

describe('useGameKeys', () => {
  it('loads the keys of «Tutti i giochi» and sends a game key raw to Rust, repeats included', async () => {
    const { wrapper } = setup()
    await flush()
    expect(bridge.bindings).toHaveBeenCalledWith('keyboard', { level: 'global' })
    const down = press('KeyX')
    press('KeyX', true)
    release('KeyX')
    expect(down.defaultPrevented).toBe(true)
    expect(bridge.key.mock.calls).toEqual([
      ['KeyX', true, false],
      ['KeyX', true, true],
      ['KeyX', false, false],
    ])
    wrapper.unmount()
  })

  it('the keyboard’s shortcuts go to Rust, which runs them; the browser’s Tab does nothing', () => {
    const { wrapper } = setup()
    const tab = press('Tab')
    release('Tab')
    press('F1')
    press('Backspace')
    expect(tab.defaultPrevented).toBe(true)
    expect(bridge.key.mock.calls).toEqual([
      ['Tab', true, false],
      ['Tab', false, false],
      ['F1', true, false],
      ['Backspace', true, false],
    ])
    wrapper.unmount()
  })

  it('F10 shows and hides the key table, never reaches Rust and never opens the window’s menu bar', () => {
    const { session, wrapper, actions } = setup()
    const down = press('F10')
    press('F10', true)
    release('F10')
    expect(down.defaultPrevented).toBe(true)
    expect(actions.toggleKeyTable).toHaveBeenCalledTimes(1)
    expect(bridge.key).not.toHaveBeenCalled()
    // With the quick menu open the key is still taken, and does nothing.
    session.menuOpen.value = true
    expect(press('F10').defaultPrevented).toBe(true)
    expect(actions.toggleKeyTable).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('F8 shows and hides the input display, never reaches Rust', () => {
    const { session, wrapper, actions } = setup()
    const down = press('F8')
    press('F8', true)
    release('F8')
    expect(down.defaultPrevented).toBe(true)
    expect(actions.toggleInputDisplay).toHaveBeenCalledTimes(1)
    expect(actions.toggleKeyTable).not.toHaveBeenCalled()
    expect(bridge.key).not.toHaveBeenCalled()
    session.menuOpen.value = true
    expect(press('F8').defaultPrevented).toBe(true)
    expect(actions.toggleInputDisplay).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('a key held when the menu opens and let go there still reaches Rust (#74)', async () => {
    const { session, wrapper } = setup()
    await flush()
    press('Backspace')
    press('Escape')
    expect(session.setMenu).toHaveBeenCalledWith(true)
    session.menuOpen.value = true
    release('Backspace')
    expect(bridge.key.mock.calls).toEqual([
      ['Backspace', true, false],
      ['Backspace', false, false],
    ])
    wrapper.unmount()
  })

  it('the window losing and getting the focus tells Rust (keys let go, pause), while a game is open', () => {
    const { wrapper } = setup()
    window.dispatchEvent(new Event('blur'))
    window.dispatchEvent(new Event('focus'))
    expect(bridge.windowFocus.mock.calls).toEqual([[false], [true]])
    wrapper.unmount()

    const shell = setup({ inGame: false })
    window.dispatchEvent(new Event('blur'))
    window.dispatchEvent(new Event('focus'))
    expect(bridge.windowFocus).toHaveBeenCalledTimes(2)
    shell.wrapper.unmount()
  })

  it('in the quick menu the game gets nothing: Esc is «back», arrows and Enter move the focus', () => {
    const { session, wrapper } = setup()
    session.menuOpen.value = true
    press('Escape')
    const arrow = press('ArrowDown')
    press('Enter')
    press('KeyX')
    press('F1')
    expect(bridge.dispatchNav.mock.calls).toEqual([
      ['back'],
      ['down', { repeat: false }],
      ['confirm', { repeat: false }],
    ])
    expect(arrow.defaultPrevented).toBe(true)
    expect(bridge.key).not.toHaveBeenCalled()
    expect(session.setMenu).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('outside a game the arrows move the focus and the game’s shortcuts go nowhere', () => {
    const { wrapper } = setup({ inGame: false })
    press('ArrowLeft')
    release('ArrowLeft')
    expect(bridge.dispatchNav.mock.calls).toEqual([['left', { repeat: false }]])
    press('F9')
    expect(bridge.key).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('F11 toggles full screen on a first press only and never reaches the browser', () => {
    const { session, wrapper } = setup()
    const first = press('F11')
    const again = press('F11', true)
    const up = release('F11')
    expect(session.toggleFullscreen).toHaveBeenCalledOnce()
    expect([first, again, up].every(e => e.defaultPrevented)).toBe(true)
    expect(bridge.key).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('stops listening when the component goes', () => {
    const { session, wrapper } = setup()
    wrapper.unmount()
    press('F9')
    press('Escape')
    expect(bridge.key).not.toHaveBeenCalled()
    expect(session.setMenu).not.toHaveBeenCalled()
  })
})
