import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { nextMillisecond } from '@/design-system/components/navHarness'
import type { GameSaves, LibraryGame, QuickSave } from '@/emu'
import DetailsSaves from './DetailsSaves.vue'

const bridge = vi.hoisted(() => ({ load: vi.fn(), restore: vi.fn() }))
vi.mock('@/emu', () => ({ emu: { saves: { restore: bridge.restore, export: vi.fn() } } }))
vi.mock('./gameSaves', async importOriginal => ({
  ...(await importOriginal<typeof import('./gameSaves')>()),
  loadGameSaves: bridge.load,
}))
vi.mock('@/composables/useToasts', () => ({
  useToasts: () => ({ notify: vi.fn() }),
  useErrorSink: () => vi.fn(),
}))
vi.mock('@/composables/useDeviceLayout', () => ({
  coarsePointer: () => false,
  useDeviceLayout: () => ({ touchDensity: ref(false), portrait: ref(false) }),
}))
vi.mock('@/composables/useUiMode', () => ({ uiMode: { tv: false } }))

vi.mock('@/lib/settingsModel', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/settingsModel')>()),
  readSetting: () => Promise.resolve({ value: '5min' }),
}))

// SaveSlot stands in as its row: the slot's number, hidden as the list says, and a button that
// says the slot was deleted.
const SlotStub = defineComponent({
  props: { quick: { type: Object, required: true }, hidden: Boolean },
  emits: ['deleted'],
  setup:
    (p, { emit }) =>
    () => {
      const slot = (p.quick as QuickSave).slot
      return h('div', { 'data-save-slot': slot, hidden: p.hidden || undefined }, [
        h('button', { 'data-delete': slot, onClick: () => emit('deleted', slot) }, `Slot ${slot}`),
      ])
    },
})

const game = { id: 'gba:abc', title: 'Pocket Quest', lastPlayed: null } as unknown as LibraryGame
const slot = (n: number, savedAt: number | null) => ({ slot: n, savedAt }) as QuickSave
const saves = (over: Partial<GameSaves>): GameSaves => ({
  inGame: { size: 131072, modified: 1 } as GameSaves['inGame'],
  quick: [],
  backups: [{ name: 'b1', at: 1, reason: 'restore' } as GameSaves['backups'][number]],
  broken: [],
  ...over,
})

function show() {
  return mount(DetailsSaves, {
    props: { game },
    attachTo: document.body,
    global: {
      plugins: [i18n],
      provide: { [DS_TEXTS as symbol]: dsTexts },
      stubs: { GameCloudRow: { render: () => h('div') }, SaveSlot: SlotStub },
    },
  })
}
const button = (w: ReturnType<typeof show>, text: string) =>
  w.findAll('button').find(b => b.text().includes(text))
const shownSlots = (w: ReturnType<typeof show>) =>
  w.findAll('[data-save-slot]').filter(s => s.attributes('hidden') === undefined)

beforeEach(() => {
  vi.clearAllMocks()
  i18n.global.locale.value = 'en'
  bridge.restore.mockResolvedValue(undefined)
})
afterEach(() => {
  document.body.innerHTML = ''
})

describe('DetailsSaves', () => {
  it('quick saves: the full ones, newest first, the 3 newest and «Show 2 more»', async () => {
    const quick = [slot(0, 50), slot(1, 10), slot(2, null), slot(3, 40), slot(4, 30), slot(5, 20)]
    bridge.load.mockResolvedValue(saves({ quick }))
    const w = show()
    await flushPromises()
    const order = w.findAll('[data-save-slot]').map(s => s.attributes('data-save-slot'))
    expect(order).toEqual(['0', '3', '4', '5', '1'])
    expect(shownSlots(w)).toHaveLength(3)
    nextMillisecond()
    await button(w, 'Show 2 more')!.trigger('click')
    expect(shownSlots(w)).toHaveLength(5)
    w.unmount()
  })

  it('a quick save deleted: the row now in its place takes the focus, the last one at the end', async () => {
    const quick = [slot(0, 50), slot(3, 40), slot(4, 30)]
    bridge.load.mockResolvedValue(saves({ quick }))
    const w = show()
    await flushPromises()
    bridge.load.mockResolvedValue(saves({ quick: [quick[0]!, quick[2]!] }))
    nextMillisecond()
    await w.get('[data-delete="3"]').trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(w.get('[data-delete="4"]').element)

    bridge.load.mockResolvedValue(saves({ quick: [quick[0]!] }))
    nextMillisecond()
    await w.get('[data-delete="4"]').trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(w.get('[data-delete="0"]').element)
    w.unmount()
  })

  it('no quick save: the empty state, and the list is not there', async () => {
    bridge.load.mockResolvedValue(saves({ quick: [slot(0, null)] }))
    const w = show()
    await flushPromises()
    expect(w.text()).toContain('No quick saves yet')
    expect(w.find('[data-slot="ed-slotlist"]').exists()).toBe(false)
    w.unmount()
  })

  it('«Import a save…» asks for V05 on this game', async () => {
    bridge.load.mockResolvedValue(saves({}))
    const w = show()
    await flushPromises()
    nextMillisecond()
    await button(w, 'Import a save')!.trigger('click')
    expect(w.emitted('import')).toHaveLength(1)
    w.unmount()
  })

  it('a broken save: «Restore a backup below» only when there is one', async () => {
    bridge.load.mockResolvedValue(saves({ broken: ['save.bad'] }))
    const w = show()
    await flushPromises()
    expect(w.text()).toContain('Restore a backup below.')
    w.unmount()

    bridge.load.mockResolvedValue(saves({ broken: ['save.bad'], backups: [] }))
    const none = show()
    await flushPromises()
    expect(none.text()).toContain('EmuDome set the file aside (save.bad).')
    expect(none.text()).not.toContain('Restore a backup below.')
    none.unmount()
  })

  it('no backup: the note says so, no list under «Backups»', async () => {
    bridge.load.mockResolvedValue(saves({ backups: [] }))
    const w = show()
    await flushPromises()
    expect(w.text()).toContain('No backups yet.')
    expect(button(w, 'Restore')).toBeUndefined()
    w.unmount()
  })

  it('a backup restored: the saves are read again and «Resume» is told (`changed`)', async () => {
    bridge.load.mockResolvedValue(saves({}))
    const w = show()
    await flushPromises()
    nextMillisecond()
    await button(w, 'Restore')!.trigger('click')
    await flushPromises()
    expect(bridge.restore).toHaveBeenCalledWith('gba:abc', 'b1')
    expect(bridge.load).toHaveBeenCalledTimes(2)
    expect(w.emitted('changed')).toHaveLength(1)
    w.unmount()
  })
})
