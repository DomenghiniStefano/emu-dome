// X03's list, mounted (Ridisegno 27): a row removed or marked read takes its focused control away,
// so the focus goes to the row now at that place, else the one before, else the panel's first
// control; nothing moves while the focus is still inside (a removal that failed).
import { describe, expect, it, vi } from 'vitest'
import { computed, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { i18n } from '@/i18n'
import type { Notification } from '@/emu'
import { useNavHarness } from '@/design-system/components/navHarness'
import NoticeList from './NoticeList.vue'
import { NoticeTone, type NoticeFilter } from './notifications'
import type { useNoticeRows } from './useNoticeRows'

vi.mock('@/emu', () => ({ emu: {} }))
vi.mock('@/composables/useDeviceLayout', () => ({
  useDeviceLayout: () => ({ touchDensity: ref(false) }),
}))

useNavHarness()

const notice = (id: number, read = false): Notification =>
  ({ id, at: 0, read, notice: { kind: 'controllerConnected', name: `Pad ${id}` } }) as Notification

function fakeRows(ids: number[]) {
  const list = ref(ids.map(id => notice(id)))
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
    when: 'now',
    cover: null,
    action: null,
  })
  const remove = vi.fn(async () => {})
  const open = vi.fn(async () => {})
  const rows = {
    sections: computed(() =>
      list.value.length ? [{ key: 'today' as const, rows: list.value.map(row) }] : [],
    ),
    counts: computed(() => ({ all: list.value.length, todo: 0, unread: list.value.length })),
    filter: ref<NoticeFilter>('all'),
    setFilter: vi.fn(),
    hasRead: computed(() => false),
    acting: ref(new Set<number>()),
    open,
    act: vi.fn(async () => false),
    remove,
  } as unknown as ReturnType<typeof useNoticeRows>
  return { rows, list, remove, open }
}

function mountList(ids: number[]) {
  const made = fakeRows(ids)
  const w = mount(
    {
      components: { NoticeList },
      setup: () => made,
      template: '<div role="dialog"><NoticeList :rows="rows" /></div>',
    },
    { global: { plugins: [i18n] }, attachTo: document.body },
  )
  return { w, ...made }
}

const removeOf = (w: ReturnType<typeof mount>, i: number) =>
  w.findAll('[data-slot="ed-item"]')[i]?.findAll('button').at(-1)
const titleOfFocus = () =>
  document.activeElement?.closest('[data-slot="ed-item"]')?.textContent ?? null

describe('NoticeList', () => {
  it('after removing a row the focus goes to the row now at its place', async () => {
    const { w, list, remove } = mountList([1, 2, 3])
    const x = removeOf(w, 0)
    ;(x?.element as HTMLElement).focus()
    await x?.trigger('click')
    expect(remove).toHaveBeenCalledTimes(1)
    list.value = list.value.filter(n => n.id !== 1)
    await nextTick()
    await nextTick()
    expect(titleOfFocus()).toContain('Title 2')
    w.unmount()
  })

  it('the last row removed: the one before it takes the focus', async () => {
    const { w, list } = mountList([1, 2])
    const x = removeOf(w, 1)
    ;(x?.element as HTMLElement).focus()
    await x?.trigger('click')
    list.value = list.value.filter(n => n.id !== 2)
    await nextTick()
    await nextTick()
    expect(titleOfFocus()).toContain('Title 1')
    w.unmount()
  })

  it('the only row removed: the panel’s first control (the filters) takes the focus', async () => {
    const { w, list } = mountList([1])
    const x = removeOf(w, 0)
    ;(x?.element as HTMLElement).focus()
    await x?.trigger('click')
    list.value = []
    await nextTick()
    await nextTick()
    expect(document.activeElement?.closest('[data-slot="ed-seg"]')).not.toBeNull()
    w.unmount()
  })

  it('marked read: «Mark as read» goes, the focus stays on that row', async () => {
    const { w, list, open } = mountList([1, 2])
    const read = w.findAll('[data-slot="ed-item"]')[0]?.findAll('button')[0]
    ;(read?.element as HTMLElement).focus()
    await read?.trigger('click')
    expect(open).toHaveBeenCalledTimes(1)
    list.value = [notice(1, true), notice(2)]
    await nextTick()
    await nextTick()
    expect(titleOfFocus()).toContain('Title 1')
    w.unmount()
  })

  it('the first row’s first control is the list’s first focus', () => {
    const { w } = mountList([1, 2])
    const first = w.find('[data-nav-initial]')
    expect(first.attributes('aria-label')).toBe('Mark as read')
    expect(first.element.closest('[data-slot="ed-item"]')?.textContent).toContain('Title 1')
    w.unmount()
  })
})
