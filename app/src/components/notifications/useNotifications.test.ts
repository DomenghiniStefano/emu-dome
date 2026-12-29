// The bell's list leaves out the sync's history lines, which «Attività» reads from `all`.
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import type { Notification } from '@/emu'
import { useNotifications } from './useNotifications'

const sent = vi.hoisted(() => [
  { id: 1, at: 2, read: true, notice: { kind: 'syncFailed', reason: 'unreachable' } },
  { id: 0, at: 1, read: false, notice: { kind: 'gamesFound', count: 1 } },
])
vi.mock('@/emu', () => ({
  emu: {
    notifications: {
      list: vi.fn(async () => sent as Notification[]),
      onChanged: vi.fn(async () => () => {}),
    },
  },
}))
vi.mock('@/composables/useToasts', () => ({ useErrorSink: () => vi.fn() }))

describe('useNotifications', () => {
  it('list is the bell’s, all has the history too', async () => {
    let n!: ReturnType<typeof useNotifications>
    const w = mount(
      defineComponent(() => {
        n = useNotifications()
        return () => h('div')
      }),
    )
    await flushPromises()
    expect(n.all.value.map(x => x.id)).toEqual([1, 0])
    expect(n.list.value.map(x => x.id)).toEqual([0])
    expect(n.unread.value).toBe(1)
    w.unmount()
  })
})
