import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import type { GameInfo, InputDisplayState } from '@/emu'
import type { GameSession } from '@/components/game/useGameSession'
import { IDLE, useInputDisplay } from './useInputDisplay'

const bridge = vi.hoisted(() => ({
  page: vi.fn(),
  set: vi.fn(async () => {}),
  watch: vi.fn(async () => {}),
  onState: vi.fn(),
  off: vi.fn(),
  push: null as ((s: InputDisplayState) => void) | null,
}))
vi.mock('@/emu', () => ({
  emu: {
    settings: { page: bridge.page, set: bridge.set },
    inputDisplay: { watch: bridge.watch, onState: bridge.onState },
  },
}))

const flush = () => new Promise(r => setTimeout(r, 0))
const PLACED = { x: 0.6, y: 0.5, w: 0.3, h: 0.3, collapsed: false }
const HELD: InputDisplayState = {
  buttons: ['a', 'right'],
  left: { x: 40, y: -10 },
  right: { x: 0, y: 0 },
}

function setup(enabled = true) {
  const session = {
    game: ref<GameInfo | null>({ title: 'MINISH' } as GameInfo),
    menuOpen: ref(false),
    launches: ref(0),
  }
  let api!: ReturnType<typeof useInputDisplay>
  const wrapper = mount(
    defineComponent({
      setup() {
        api = useInputDisplay(session as unknown as GameSession, () => enabled)
        return () => h('div')
      },
    }),
  )
  return { session, wrapper, api }
}

async function start(session: ReturnType<typeof setup>['session']) {
  session.launches.value += 1
  await flush()
}

beforeEach(() => {
  vi.clearAllMocks()
  bridge.push = null
  bridge.page.mockResolvedValue([
    { key: 'pad.inputdisp', value: true },
    { key: 'pad.idplace', value: JSON.stringify(PLACED) },
  ])
  bridge.onState.mockImplementation(async (cb: (s: InputDisplayState) => void) => {
    bridge.push = cb
    return bridge.off
  })
})

describe('useInputDisplay', () => {
  it('is off until the setting says so, then F8 shows and hides it', async () => {
    bridge.page.mockResolvedValue([{ key: 'pad.inputdisp', value: false }])
    const { session, api, wrapper } = setup()
    await start(session)
    expect(api.visible.value).toBe(false)
    expect(bridge.watch).not.toHaveBeenCalled()
    api.toggle()
    expect(api.visible.value).toBe(true)
    api.toggle()
    expect(api.visible.value).toBe(false)
    wrapper.unmount()
  })

  it('appears when a game starts where it was left, and Rust is asked to send the input', async () => {
    const { session, api, wrapper } = setup()
    await start(session)
    expect(api.visible.value).toBe(true)
    expect(api.placement.value).toEqual(PLACED)
    expect(bridge.watch).toHaveBeenCalledWith(true)
    bridge.push?.(HELD)
    expect(api.state.value).toEqual(HELD)
    wrapper.unmount()
  })

  it('hidden, it stops the flow and forgets what was held', async () => {
    const { session, api, wrapper } = setup()
    await start(session)
    bridge.push?.(HELD)
    session.menuOpen.value = true
    await flush()
    expect(api.visible.value).toBe(false)
    expect(bridge.off).toHaveBeenCalledTimes(1)
    expect(bridge.watch).toHaveBeenLastCalledWith(false)
    expect(api.state.value).toEqual(IDLE)
    // The menu closes: asked again.
    session.menuOpen.value = false
    await flush()
    expect(bridge.watch).toHaveBeenLastCalledWith(true)
    wrapper.unmount()
  })

  it('the × hides it for this game only', async () => {
    const { session, api, wrapper } = setup()
    await start(session)
    api.hide()
    await flush()
    expect(api.visible.value).toBe(false)
    expect(bridge.watch).toHaveBeenLastCalledWith(false)
    await start(session)
    expect(api.visible.value).toBe(true)
    wrapper.unmount()
  })

  it('never asks for the input on the phone or a touch screen', async () => {
    const { session, api, wrapper } = setup(false)
    await start(session)
    expect(bridge.page).not.toHaveBeenCalled()
    api.toggle()
    await flush()
    expect(api.visible.value).toBe(false)
    expect(bridge.watch).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('a stop that overtakes a start never asks for the input, and lets go of the listener', async () => {
    let listening!: (off: () => void) => void
    bridge.onState.mockImplementation(
      () => new Promise<() => void>(resolve => (listening = resolve)),
    )
    const { session, api, wrapper } = setup()
    await start(session)
    expect(api.visible.value).toBe(true)
    api.hide()
    await nextTick()
    listening(bridge.off)
    await flush()
    expect(bridge.off).toHaveBeenCalledTimes(1)
    expect(bridge.watch).not.toHaveBeenCalledWith(true)
    wrapper.unmount()
  })

  it('keeps its place on this device when a drag or a resize ends', async () => {
    const { session, api, wrapper } = setup()
    await start(session)
    const moved = { x: 0.1, y: 0.2, w: 0.25, h: 0.3, collapsed: false }
    api.place(moved)
    expect(api.placement.value).toEqual(moved)
    expect(bridge.set).toHaveBeenCalledWith(
      'pad.idplace',
      { level: 'global' },
      JSON.stringify(moved),
    )
    wrapper.unmount()
  })

  it('closing the game while it shows ends the flow with the app', async () => {
    const { session, wrapper } = setup()
    await start(session)
    wrapper.unmount()
    expect(bridge.off).toHaveBeenCalledTimes(1)
    expect(bridge.watch).toHaveBeenLastCalledWith(false)
  })
})
