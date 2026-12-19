import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { h, ref } from 'vue'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import type { GameSaves, LibraryGame } from '@/emu'
import DetailsSaves from './DetailsSaves.vue'

const bridge = vi.hoisted(() => ({ load: vi.fn(), restore: vi.fn() }))
vi.mock('@/emu', () => ({ emu: { saves: { restore: bridge.restore, export: vi.fn() } } }))
vi.mock('./gameSaves', () => ({ loadGameSaves: bridge.load }))
vi.mock('@/composables/useToasts', () => ({
  useToasts: () => ({ notify: vi.fn() }),
  useErrorSink: () => vi.fn(),
}))
vi.mock('@/composables/useDeviceLayout', () => ({
  coarsePointer: () => false,
  useDeviceLayout: () => ({ touchDensity: ref(false), portrait: ref(false) }),
}))
vi.mock('@/composables/useUiMode', () => ({ uiMode: { tv: false } }))

const game = { id: 'gba:abc', title: 'Pocket Quest', lastPlayed: null } as unknown as LibraryGame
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
    global: {
      plugins: [i18n],
      provide: { [DS_TEXTS as symbol]: dsTexts },
      stubs: { GameCloudRow: { render: () => h('div') }, SaveSlot: { render: () => h('div') } },
    },
  })
}
const button = (w: ReturnType<typeof show>, text: string) =>
  w.findAll('button').find(b => b.text() === text)

beforeEach(() => {
  vi.clearAllMocks()
  i18n.global.locale.value = 'en'
  bridge.restore.mockResolvedValue(undefined)
})

describe('DetailsSaves', () => {
  it('«Show backups» is there with an in-game save too, and goes to them', async () => {
    bridge.load.mockResolvedValue(saves({}))
    const w = show()
    await flushPromises()
    const backups = button(w, 'Show backups')!
    expect(backups.attributes('aria-disabled')).toBeUndefined()
    await backups.trigger('click')
    expect(w.emitted('backups')).toHaveLength(1)
  })

  it('no backup: «Show backups» unavailable, the note says why', async () => {
    bridge.load.mockResolvedValue(saves({ backups: [] }))
    const w = show()
    await flushPromises()
    const backups = button(w, 'Show backups')!
    expect(backups.attributes('aria-disabled')).toBe('true')
    expect(w.find(`#${backups.attributes('aria-describedby')}`).exists()).toBe(true)
  })

  it('a backup restored: the saves are read again and «Resume» is told (`changed`)', async () => {
    bridge.load.mockResolvedValue(saves({}))
    const w = show()
    await flushPromises()
    await button(w, 'Restore')!.trigger('click')
    await flushPromises()
    expect(bridge.restore).toHaveBeenCalledWith('gba:abc', 'b1')
    expect(bridge.load).toHaveBeenCalledTimes(2)
    expect(w.emitted('changed')).toHaveLength(1)
  })
})
