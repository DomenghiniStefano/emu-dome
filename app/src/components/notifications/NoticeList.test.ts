// X03's list, mounted (Ridisegno 27): a row removed or marked read takes its focused control away,
// so the focus goes to the row now at that place, else the one before, else the panel's first
// control; nothing moves while the focus is still inside (a removal that failed). «Elimina le
// lette» going with the read ones leaves the focus on the last row, else on the filters. Unread
// rows say so in words; each section is named.
import { describe, expect, it, vi } from 'vitest'
import { computed, nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { i18n } from '@/i18n'
import type { Notification } from '@/emu'
import { useNavHarness } from '@/design-system/components/navHarness'
import { Popover } from '@/design-system/components/popover'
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
  const clearAll = vi.fn(async () => {
    list.value = []
  })
  const rows = {
    sections: computed(() =>
      list.value.length ? [{ key: 'today' as const, rows: list.value.map(row) }] : [],
    ),
    counts: computed(() => ({ all: list.value.length, todo: 0, unread: list.value.length })),
    filter: ref<NoticeFilter>('all'),
    setFilter: vi.fn(),
    hasRead: computed(() => list.value.some(n => n.read)),
    acting: ref(new Set<number>()),
    open,
    act: vi.fn(async () => false),
    remove,
    clearRead: vi.fn(async () => {
      list.value = list.value.filter(n => !n.read)
    }),
    clearAll,
  } as unknown as ReturnType<typeof useNoticeRows>
  return { rows, list, remove, open, clearAll }
}

function mountList(ids: number[], read: number[] = []) {
  const made = fakeRows(ids, read)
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

  const clearButton = (w: ReturnType<typeof mount>) =>
    w.findAll('button').find(b => b.text() === 'Delete the read ones')

  it('«Delete the read ones» goes with the read ones: the focus goes to the last row left', async () => {
    const { w } = mountList([1, 2, 3], [3])
    const clear = clearButton(w)
    ;(clear?.element as HTMLElement).focus()
    await clear?.trigger('click')
    await flushPromises()
    expect(clearButton(w)).toBeUndefined()
    expect(titleOfFocus()).toContain('Title 2')
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Mark as read')
    w.unmount()
  })

  it('«Delete the read ones» with every row read: the focus goes to the filters', async () => {
    const { w } = mountList([1, 2], [1, 2])
    const clear = clearButton(w)
    ;(clear?.element as HTMLElement).focus()
    await clear?.trigger('click')
    await flushPromises()
    expect(document.activeElement?.closest('[data-slot="ed-seg"]')).not.toBeNull()
    expect(document.activeElement?.textContent).toContain('All')
    w.unmount()
  })

  const pageButton = (text: string) =>
    [...document.querySelectorAll('button')].filter(b => b.textContent?.trim() === text)

  it('«Delete all» asks first; confirmed, every row goes and the focus goes to the filters', async () => {
    const { w, clearAll } = mountList([1, 2], [2])
    const focused: string[] = []
    const log = (e: FocusEvent) => focused.push((e.target as HTMLElement).textContent?.trim() ?? '')
    document.addEventListener('focusin', log)
    const ask = pageButton('Delete all')[0]
    ask?.focus()
    ask?.click()
    await flushPromises()
    expect(document.body.textContent).toContain('Delete all notifications?')
    expect(clearAll).not.toHaveBeenCalled()
    // The Dialog's own «Delete all» (the list's is the first).
    pageButton('Delete all').at(-1)?.click()
    await flushPromises()
    await nextTick()
    expect(clearAll).toHaveBeenCalledTimes(1)
    expect(document.body.textContent).not.toContain('Delete all notifications?')
    expect(document.activeElement?.closest('[data-slot="ed-seg"]')).not.toBeNull()
    expect(focused.at(-1)).toContain('All')
    document.removeEventListener('focusin', log)
    w.unmount()
  })

  it('«Delete all» cancelled: nothing goes', async () => {
    const { w, clearAll } = mountList([1])
    pageButton('Delete all')[0]?.click()
    await flushPromises()
    pageButton('Cancel').at(-1)?.click()
    await flushPromises()
    expect(clearAll).not.toHaveBeenCalled()
    expect(document.body.textContent).not.toContain('Delete all notifications?')
    w.unmount()
  })

  it('an unread row says so in words, a read one does not', () => {
    const { w } = mountList([1, 2], [2])
    const [unread, read] = w.findAll('[data-slot="ed-item"]')
    expect(unread?.text()).toContain('Unread')
    expect(read?.text()).not.toContain('Unread')
    w.unmount()
  })

  it('each section is named by its label', () => {
    const { w } = mountList([1])
    expect(w.find('section').attributes('aria-label')).toBe('Today')
    w.unmount()
  })
})

// #470: in the desktop Popover (as the bell opens it), «Elimina tutte»'s question takes the focus
// over the panel: the panel stays; confirmed, the list empties and the focus goes to the filters;
// cancelled, back on «Delete all».
describe('NoticeList in the bell’s Popover', () => {
  async function inPopover(ids: number[]) {
    const made = fakeRows(ids)
    const open = ref(true)
    const w = mount(
      {
        components: { NoticeList, Popover },
        setup: () => ({ ...made, open }),
        template:
          '<Popover v-model:open="open" title="Notifiche"><template #trigger><button>Bell</button></template><NoticeList :rows="rows" /></Popover>',
      },
      { global: { plugins: [i18n] }, attachTo: document.body },
    )
    for (let i = 0; i < 6; i++) await nextTick()
    const focused: string[] = []
    const log = (e: FocusEvent) =>
      focused.push((e.target as HTMLElement).textContent?.trim().slice(0, 20) ?? '')
    document.addEventListener('focusin', log)
    const done = () => {
      document.removeEventListener('focusin', log)
      w.unmount()
    }
    return { ...made, open, focused, done }
  }
  const press = async (text: string, at: 'first' | 'last' = 'first') => {
    const all = [...document.querySelectorAll<HTMLElement>('button')].filter(
      b => b.textContent?.trim() === text,
    )
    const b = at === 'first' ? all[0] : all.at(-1)
    b?.focus()
    b?.click()
    await flushPromises()
    for (let i = 0; i < 6; i++) await nextTick()
  }

  it('confirmed: the panel stays, the list empties, the focus goes to the filters', async () => {
    const { open, clearAll, focused, done } = await inPopover([1, 2])
    await press('Delete all')
    expect(document.querySelector('[role=alertdialog]')).not.toBeNull()
    expect(focused).toContain('Cancel')
    expect(open.value).toBe(true)
    await press('Delete all', 'last')
    expect(clearAll).toHaveBeenCalledTimes(1)
    expect(document.querySelector('[role=alertdialog]')).toBeNull()
    expect(open.value).toBe(true)
    expect(document.activeElement?.closest('[data-slot="ed-seg"]')).not.toBeNull()
    done()
  })

  it('cancelled: the panel stays and «Delete all» has the focus again', async () => {
    const { open, clearAll, focused, done } = await inPopover([1])
    await press('Delete all')
    await press('Cancel', 'last')
    expect(clearAll).not.toHaveBeenCalled()
    expect(open.value).toBe(true)
    expect(focused.at(-1)).toBe('Delete all')
    done()
  })
})
