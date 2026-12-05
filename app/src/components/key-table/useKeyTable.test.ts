import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import type { GameInfo } from '@/emu'
import type { GameSession } from '@/components/game/useGameSession'
import { useKeyTable } from './useKeyTable'

const bridge = vi.hoisted(() => ({
  page: vi.fn(),
  set: vi.fn(async () => {}),
}))
vi.mock('@/emu', () => ({
  emu: { settings: { page: bridge.page, set: bridge.set } },
}))

const flush = () => new Promise(r => setTimeout(r, 0))
const PLACED = { x: 0.2, y: 0.1, w: 0.4, h: 0.3, collapsed: true }

function setup(enabled = true) {
  const session = {
    game: ref<GameInfo | null>({ title: 'MINISH' } as GameInfo),
    menuOpen: ref(false),
    launches: ref(0),
  }
  let api!: ReturnType<typeof useKeyTable>
  const wrapper = mount(
    defineComponent({
      setup() {
        api = useKeyTable(session as unknown as GameSession, () => enabled)
        return () => h('div')
      },
    }),
  )
  return { session, wrapper, api }
}

/** A game starts: its launch counter goes up and the settings are read. */
async function start(session: ReturnType<typeof setup>['session']) {
  session.launches.value += 1
  await flush()
}

beforeEach(() => {
  vi.clearAllMocks()
  bridge.page.mockResolvedValue([
    { key: 'pad.keytable', value: true },
    { key: 'pad.ktplace', value: JSON.stringify(PLACED) },
  ])
})

describe('useKeyTable', () => {
  it('appears when a game starts, where it was left', async () => {
    const { session, api, wrapper } = setup()
    expect(api.visible.value).toBe(false)
    await start(session)
    expect(api.visible.value).toBe(true)
    expect(api.placement.value).toEqual(PLACED)
    wrapper.unmount()
  })

  it('stays away at the start with «Mostra i tasti all’avvio» off, and F10 shows it', async () => {
    bridge.page.mockResolvedValue([{ key: 'pad.keytable', value: false }])
    const { session, api, wrapper } = setup()
    await start(session)
    expect(api.visible.value).toBe(false)
    expect(api.placement.value).toBeNull()
    api.toggle()
    expect(api.visible.value).toBe(true)
    api.toggle()
    expect(api.visible.value).toBe(false)
    wrapper.unmount()
  })

  it('the × hides it for this game only: the next start shows it again', async () => {
    const { session, api, wrapper } = setup()
    await start(session)
    api.hide()
    expect(api.visible.value).toBe(false)
    await start(session)
    expect(api.visible.value).toBe(true)
    wrapper.unmount()
  })

  it('is hidden while the quick menu is open, back when it closes', async () => {
    const { session, api, wrapper } = setup()
    await start(session)
    session.menuOpen.value = true
    await nextTick()
    expect(api.visible.value).toBe(false)
    session.menuOpen.value = false
    expect(api.visible.value).toBe(true)
    wrapper.unmount()
  })

  it('is not there without a game, and never on a touch screen or the phone', async () => {
    const { session, api, wrapper } = setup()
    await start(session)
    session.game.value = null
    expect(api.visible.value).toBe(false)
    api.toggle()
    expect(api.visible.value).toBe(false)
    wrapper.unmount()

    const phone = setup(false)
    await start(phone.session)
    expect(bridge.page).toHaveBeenCalledTimes(1)
    expect(phone.api.visible.value).toBe(false)
    phone.wrapper.unmount()
  })

  it('keeps its place on this device when a drag, a resize or the collapse ends', async () => {
    const { session, api, wrapper } = setup()
    await start(session)
    const moved = { x: 0.5, y: 0.5, w: 0.3, h: 0.3, collapsed: false }
    api.place(moved)
    expect(api.placement.value).toEqual(moved)
    expect(bridge.set).toHaveBeenCalledWith(
      'pad.ktplace',
      { level: 'global' },
      JSON.stringify(moved),
    )
    wrapper.unmount()
  })

  it('an unreadable stored place is the first place; a newer start drops an older answer', async () => {
    bridge.page.mockResolvedValue([{ key: 'pad.ktplace', value: 'garbage' }])
    const { session, api, wrapper } = setup()
    await start(session)
    expect(api.placement.value).toBeNull()

    let release!: (rows: unknown) => void
    bridge.page.mockReturnValueOnce(new Promise(r => (release = r)))
    session.launches.value += 1
    await nextTick()
    bridge.page.mockResolvedValueOnce([{ key: 'pad.keytable', value: false }])
    session.launches.value += 1
    await flush()
    release([{ key: 'pad.keytable', value: true }])
    await flush()
    expect(api.visible.value).toBe(false)
    wrapper.unmount()
  })
})
