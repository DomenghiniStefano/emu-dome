// X03's list, mounted (Ridisegno 2 · 14): a row removed or marked read takes its focused control
// away, so the focus goes to the row now at that place, else the one before, else the chosen
// filter; nothing moves while the focus is still inside (a removal that failed). The chosen filter
// is the first focus; the counts sit after the filters' words; each group names its rows; unread
// rows say so in words; nothing at all shows the illustration and no filters, a filter with
// nothing in it its title alone; `focusNearest` (after the head's deletions) finds the nearest
// control left.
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

function fakeRows(ids: number[], read: number[] = []) {
  const list = ref(ids.map(id => notice(id, read.includes(id))))
  const filter = ref<NoticeFilter>('all')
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
  const shown = computed(() => list.value.filter(n => filter.value !== 'unread' || !n.read))
  const remove = vi.fn(async () => {})
  const open = vi.fn(async () => {})
  const rows = {
    sections: computed(() =>
      shown.value.length ? [{ key: 'today' as const, rows: shown.value.map(row) }] : [],
    ),
    counts: computed(() => ({
      all: list.value.length,
      todo: 0,
      unread: list.value.filter(n => !n.read).length,
    })),
    filter,
    setFilter: (f: NoticeFilter) => (filter.value = f),
    acting: ref(new Set<number>()),
    open,
    act: vi.fn(async () => false),
    remove,
  } as unknown as ReturnType<typeof useNoticeRows>
  return { rows, list, filter, remove, open }
}

function mountList(ids: number[], read: number[] = []) {
  const made = fakeRows(ids, read)
  const w = mount(
    {
      components: { NoticeList },
      setup: () => made,
      template: '<div data-slot="ed-notices"><NoticeList :rows="rows" /></div>',
    },
    { global: { plugins: [i18n] }, attachTo: document.body },
  )
  return { w, ...made }
}

const items = (w: ReturnType<typeof mount>) => w.findAll('[data-slot="ed-item"]')
const removeOf = (w: ReturnType<typeof mount>, i: number) =>
  items(w)[i]?.find('[data-notice="del"]')
const titleOfFocus = () =>
  document.activeElement?.closest('[data-slot="ed-item"]')?.textContent ?? null
const settle = async () => {
  await nextTick()
  await nextTick()
}

describe('NoticeList', () => {
  it('after removing a row the focus goes to the row now at its place', async () => {
    const { w, list, remove } = mountList([1, 2, 3])
    const x = removeOf(w, 0)
    ;(x?.element as HTMLElement).focus()
    await x?.trigger('click')
    expect(remove).toHaveBeenCalledTimes(1)
    list.value = list.value.filter(n => n.id !== 1)
    await settle()
    expect(titleOfFocus()).toContain('Title 2')
    w.unmount()
  })

  it('the last row removed: the one before it takes the focus', async () => {
    const { w, list } = mountList([1, 2])
    const x = removeOf(w, 1)
    ;(x?.element as HTMLElement).focus()
    await x?.trigger('click')
    list.value = list.value.filter(n => n.id !== 2)
    await settle()
    expect(titleOfFocus()).toContain('Title 1')
    w.unmount()
  })

  it('marked read under «Unread»: the row goes, the chosen filter takes the focus', async () => {
    const { w, list, filter, open } = mountList([1])
    filter.value = 'unread'
    await settle()
    const read = items(w)[0]?.find('[data-notice="read"]')
    ;(read?.element as HTMLElement).focus()
    await read?.trigger('click')
    expect(open).toHaveBeenCalledTimes(1)
    list.value = [notice(1, true)]
    await settle()
    expect(document.activeElement?.getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement?.textContent).toContain('Unread')
    w.unmount()
  })

  it('marked read under «All»: the focus goes on to the next row, never to that row’s ×', async () => {
    const { w, list } = mountList([1, 2])
    const read = items(w)[0]?.find('[data-notice="read"]')
    ;(read?.element as HTMLElement).focus()
    await read?.trigger('click')
    list.value = [notice(1, true), notice(2)]
    await settle()
    expect(titleOfFocus()).toContain('Title 2')
    expect(document.activeElement?.getAttribute('data-notice')).toBe('read')
    w.unmount()
  })

  it('the last row marked read: the focus stays on it', async () => {
    const { w, list } = mountList([1])
    const read = items(w)[0]?.find('[data-notice="read"]')
    ;(read?.element as HTMLElement).focus()
    await read?.trigger('click')
    list.value = [notice(1, true)]
    await settle()
    expect(titleOfFocus()).toContain('Title 1')
    w.unmount()
  })

  it('a removal that failed (the focus still inside): nothing moves', async () => {
    const { w, list } = mountList([1, 2])
    const x = removeOf(w, 0)
    ;(x?.element as HTMLElement).focus()
    await x?.trigger('click')
    list.value = [...list.value]
    await settle()
    expect(document.activeElement).toBe(x?.element)
    w.unmount()
  })

  it('the chosen filter is the first focus; the counts follow the words', async () => {
    const { w, filter } = mountList([1, 2], [2])
    filter.value = 'unread'
    await settle()
    const first = w.find('[data-nav-initial]')
    expect(first.attributes('aria-checked')).toBe('true')
    const options = w
      .findAll('[data-slot="ed-seg__opt"]')
      .map(o => [o.text(), o.find('[data-slot="ed-seg__count"]').text()])
    expect(options).toEqual([
      ['All2', '2'],
      ['To do0', '0'],
      ['Unread1', '1'],
    ])
    w.unmount()
  })

  it('each group names its rows; an unread row says so in words, a read one does not', () => {
    const { w } = mountList([1, 2], [2])
    const list = w.find('[role="list"]')
    const label = document.getElementById(list.attributes('aria-labelledby') ?? '')
    expect(label?.textContent?.trim()).toBe('Today')
    const [unread, read] = items(w)
    expect(unread?.text()).toContain('Unread')
    expect(read?.text()).not.toContain('Unread')
    w.unmount()
  })

  it('nothing at all: the illustration, its words, no filters', () => {
    const { w } = mountList([])
    expect(w.find('[data-slot="ed-seg"]').exists()).toBe(false)
    expect(w.find('[data-slot="ed-illo"]').exists()).toBe(true)
    expect(w.text()).toContain('No notifications')
    w.unmount()
  })

  it('a filter with nothing in it: its title alone, the filters stay', async () => {
    const { w, filter } = mountList([1], [1])
    filter.value = 'unread'
    await settle()
    expect(w.find('[data-slot="ed-seg"]').exists()).toBe(true)
    expect(w.find('[data-slot="ed-illo"]').exists()).toBe(false)
    expect(w.text()).toContain('No unread notifications')
    w.unmount()
  })

  it('focusNearest: the last row left, else the empty state', async () => {
    const { w, list } = mountList([1, 2])
    const nl = w.findComponent(NoticeList).vm as unknown as { focusNearest: () => void }
    nl.focusNearest()
    expect(titleOfFocus()).toContain('Title 2')
    list.value = []
    await settle()
    nl.focusNearest()
    expect(document.activeElement?.textContent).toContain('No notifications')
    w.unmount()
  })
})
