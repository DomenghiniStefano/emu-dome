// X03 on the desktop (Ridisegno 2 · 14, a13-015, a13-016; ported from #470's «NoticeList in the
// bell's Popover»): «…» in the Popover's head opens its Menu over the panel, «Delete all…» asks in
// a Dialog over it. The panel stays open throughout; confirmed, the list empties and the focus goes
// to the empty state; cancelled, nothing goes and the focus is back on «…».
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h, nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { i18n } from '@/i18n'
import type { Notification } from '@/emu'
import { createToasts, provideToasts } from '@/composables/useToasts'
import { dispatchNav, useNavScope } from '@/nav'
import { nextMillisecond, track, useNavHarness } from '@/design-system/components/navHarness'
import NotificationBell from './NotificationBell.vue'
import { NoticeTone, type NoticeFilter } from './notifications'

vi.mock('@/emu', () => ({ emu: {} }))
vi.mock('@/composables/useDeviceLayout', () => ({
  useDeviceLayout: () => ({ touchDensity: ref(false) }),
}))

// The bell's rows: two unread notices; «Delete all» empties them.
const fake = vi.hoisted(() => ({ rows: null as unknown }))
vi.mock('./useNoticeRows', () => ({ useNoticeRows: () => fake.rows }))

useNavHarness()

const notice = (id: number): Notification =>
  ({
    id,
    at: 0,
    read: false,
    notice: { kind: 'controllerConnected', name: `Pad ${id}` },
  }) as Notification

function fakeRows(ids: number[]) {
  const list = ref(ids.map(notice))
  const row = (n: Notification) => ({
    n,
    view: {
      title: `Title ${n.id}`,
      game: null,
      gameTitle: null,
      text: `Pad ${n.id}`,
      icon: 'controller' as const,
      tone: NoticeTone.Faint,
      action: null,
    },
    when: '11:20',
    text: `Pad ${n.id}`,
    action: null,
  })
  const clearAll = vi.fn(async () => {
    list.value = []
    return true
  })
  fake.rows = {
    sections: computed(() =>
      list.value.length ? [{ key: 'today' as const, rows: list.value.map(row) }] : [],
    ),
    counts: computed(() => ({ all: list.value.length, todo: 0, unread: list.value.length })),
    unread: computed(() => list.value.length),
    filter: ref<NoticeFilter>('all'),
    setFilter: vi.fn(),
    acting: ref(new Set<number>()),
    refresh: vi.fn(),
    open: vi.fn(async () => {}),
    act: vi.fn(async () => false),
    remove: vi.fn(async () => {}),
    markAllRead: vi.fn(async () => true),
    clearRead: vi.fn(async () => true),
    clearAll,
  }
  return { clearAll }
}

const settle = async () => {
  await flushPromises()
  for (let i = 0; i < 6; i++) await nextTick()
}
const button = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('button')].find(
    b => b.getAttribute('aria-label') === name || b.textContent?.trim() === name,
  )
const panel = () => document.querySelector('[data-slot="ed-popover"]')

async function bellOpen(ids: number[]) {
  const made = fakeRows(ids)
  track(
    mount(
      defineComponent({
        setup() {
          provideToasts(createToasts())
          const root = ref<HTMLElement | null>(null)
          useNavScope(root)
          return () => h('main', { ref: root }, [h(NotificationBell)])
        },
      }),
      { global: { plugins: [i18n] }, attachTo: document.body },
    ),
  )
  await settle()
  // Vue drops a click in the millisecond its handler was attached (popover.test.ts).
  nextMillisecond()
  button('Notifications: 2 unread')!.focus()
  dispatchNav('confirm')
  await settle()
  expect(panel()).not.toBeNull()
  // «…» opens its Menu over the panel; «Delete all…» asks.
  const more = button('More actions on the notifications')!
  more.focus()
  dispatchNav('confirm')
  await settle()
  const item = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(i =>
    i.textContent?.includes('Delete all…'),
  )!
  item.focus()
  dispatchNav('confirm')
  await settle()
  return { ...made, more }
}

afterEach(() => {
  fake.rows = null
})

describe('NotificationBell', () => {
  it('«Delete all…» confirmed over the Popover: the panel stays, the list empties', async () => {
    const { clearAll } = await bellOpen([1, 2])
    expect(document.querySelector('[role="alertdialog"], [aria-modal]')).not.toBeNull()
    expect(document.activeElement?.textContent?.trim()).toBe('Cancel')
    expect(panel()).not.toBeNull()
    button('Delete all')?.click()
    await settle()
    expect(clearAll).toHaveBeenCalledTimes(1)
    expect(panel()).not.toBeNull()
    expect(document.querySelector('[data-slot="ed-item"]')).toBeNull()
    expect(document.activeElement?.closest('[data-slot="ed-empty"]')).not.toBeNull()
  })

  it('cancelled: the panel stays, nothing goes, «…» has the focus again', async () => {
    const { clearAll, more } = await bellOpen([1, 2])
    dispatchNav('confirm')
    await settle()
    expect(clearAll).not.toHaveBeenCalled()
    expect(panel()).not.toBeNull()
    expect(document.activeElement).toBe(more)
  })
})
