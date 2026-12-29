// The rows' clock (Ridisegno 2 · 14, review L1): a list left open overnight (the phone's Notifiche
// page) reads the clock again when a notice arrives, so yesterday's go under «Prima» and the new
// one under «Oggi».
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { i18n } from '@/i18n'
import type { Notification } from '@/emu'
import { useNoticeRows } from './useNoticeRows'

const store = vi.hoisted(() => ({ list: null as unknown }))
vi.mock('./useNotifications', async () => {
  const { ref } = await import('vue')
  const list = ref<Notification[]>([])
  store.list = list
  return {
    useNotifications: () => ({
      list,
      unread: ref(0),
      markRead: vi.fn(),
      markAllRead: vi.fn(),
      remove: vi.fn(),
      clearRead: vi.fn(),
      clearAll: vi.fn(),
    }),
  }
})
vi.mock('@/emu', () => ({ emu: {} }))
vi.mock('@/composables/useDeviceLayout', () => ({
  useDeviceLayout: () => ({ device: ref('phone') }),
}))
vi.mock('@/composables/useUpdateOffer', () => ({
  useUpdateOffer: () => ({ version: ref(null), restart: vi.fn() }),
}))
vi.mock('@/components/cloud/useCloudSync', () => ({ useCloudSync: () => ({ choose: vi.fn() }) }))
vi.mock('@/components/shell/useShellJump', () => ({ useShellJump: () => null }))

const at = (d: number, h: number) => new Date(2026, 11, d, h).getTime()
const notice = (id: number, ms: number): Notification =>
  ({
    id,
    at: ms,
    read: false,
    notice: { kind: 'controllerConnected', name: `Pad ${id}` },
  }) as Notification

afterEach(() => {
  vi.useRealTimers()
})

describe('useNoticeRows', () => {
  it('a notice arriving the next morning: it is «Oggi», yesterday’s goes under «Prima»', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(at(27, 23))
    const list = store.list as { value: Notification[] }
    list.value = [notice(1, at(27, 22))]
    let rows!: ReturnType<typeof useNoticeRows>
    const w = mount(
      defineComponent(() => {
        rows = useNoticeRows()
        return () => h('div')
      }),
      { global: { plugins: [i18n] } },
    )
    const keys = () => rows.sections.value.map(s => [s.key, s.rows.map(r => r.n.id)])
    expect(keys()).toEqual([['today', [1]]])
    vi.setSystemTime(at(28, 7))
    list.value = [notice(2, at(28, 7)), ...list.value]
    await nextTick()
    expect(keys()).toEqual([
      ['today', [2]],
      ['earlier', [1]],
    ])
    w.unmount()
  })
})
