// #390: a notice's system notification pressed is taken from Rust once the list is loaded: one
// pressed before the page listened (a tap that started the app) is carried out as the bell's row,
// its button's action included; at the event it is taken again; in game it is taken and dropped.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { i18n } from '@/i18n'
import type { Notification } from '@/emu'
import NoticeBanners from './NoticeBanners.vue'

const pressed = vi.hoisted(() => ({
  queue: [] as Array<{ id: number; action: string | null }>,
  fire: null as null | (() => void),
}))
const list = ref<Notification[]>([])
const loaded = ref(false)
const rows = {
  rowOf: (n: Notification) => ({ n, view: {}, action: 'choose' as const }),
  act: vi.fn(async () => true),
  open: vi.fn(async () => {}),
}

vi.mock('@/emu', () => ({
  emu: {
    notifications: {
      takePressed: vi.fn(async () => pressed.queue.shift() ?? null),
      onPressed: vi.fn(async (cb: () => void) => {
        pressed.fire = cb
        return () => {}
      }),
      toast: vi.fn(async () => {}),
    },
  },
}))
vi.mock('./useNotifications', () => ({ useNotifications: () => ({ list, loaded }) }))
vi.mock('./useNoticeRows', () => ({ useNoticeRows: () => rows }))
vi.mock('@/composables/useToasts', () => ({ useToasts: () => ({ notify: vi.fn() }) }))

const notice = { id: 7, at: 0, read: false, notice: { kind: 'savesConflict' } } as Notification

enableAutoUnmount(afterEach)

beforeEach(() => {
  pressed.queue = []
  pressed.fire = null
  list.value = []
  loaded.value = false
  rows.act.mockClear()
  rows.open.mockClear()
})

async function mountLoaded(inGame = false) {
  mount(NoticeBanners, { props: { inGame }, global: { plugins: [i18n] } })
  await flushPromises()
  list.value = [notice]
  loaded.value = true
  await flushPromises()
}

describe('NoticeBanners: a pressed notice', () => {
  it('pressed before the page listened is opened once the list is loaded', async () => {
    pressed.queue.push({ id: 7, action: null })
    await mountLoaded()
    expect(rows.open).toHaveBeenCalledWith(notice)
    expect(rows.act).not.toHaveBeenCalled()
  })

  it('at its event, carries out its button action once', async () => {
    await mountLoaded()
    pressed.queue.push({ id: 7, action: 'choose' })
    pressed.fire?.()
    pressed.fire?.()
    await flushPromises()
    expect(rows.act).toHaveBeenCalledTimes(1)
    expect(rows.act).toHaveBeenCalledWith(notice, 'choose')
  })

  it('in game the press is taken and nothing runs', async () => {
    pressed.queue.push({ id: 7, action: null })
    await mountLoaded(true)
    expect(pressed.queue).toEqual([])
    expect(rows.open).not.toHaveBeenCalled()
  })
})
