// A slot's row in a game's details: its «…», its details, and the tags beside its name (a03-029).
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import { config, mount } from '@vue/test-utils'
import { dispatchNav } from '@/nav'
import type { LibraryGame, QuickSave } from '@/emu'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { scope, useNavHarness } from '@/design-system/components/navHarness'
import { SlotList, SlotListForm } from '@/design-system/components/slot-tile'
import SaveSlot from './SaveSlot.vue'

const bridge = vi.hoisted(() => ({
  deleteQuick: vi.fn(),
  exportIt: vi.fn(),
  notify: vi.fn(),
  fail: vi.fn(),
}))
vi.mock('@/emu', () => ({
  emu: {
    settings: { onChanged: () => Promise.resolve(() => {}) },
    saves: { deleteQuick: bridge.deleteQuick, export: bridge.exportIt },
  },
  isAutoSlot: (s: number) => s === 0,
  AUTO_SLOT: 0,
}))
vi.mock('@/composables/useToasts', () => ({
  useToasts: () => ({ notify: bridge.notify }),
  useErrorSink: () => bridge.fail,
}))
// `general.confirmdel` off: «Elimina lo slot» deletes at once.
vi.mock('./askBeforeDelete', () => ({ askBeforeDelete: async () => false }))

useNavHarness()
beforeAll(() => {
  config.global.plugins = [...(config.global.plugins ?? []), i18n]
})
afterAll(() => {
  config.global.plugins = (config.global.plugins ?? []).filter(p => p !== i18n)
})

const settle = async () => {
  for (let i = 0; i < 6; i++) await nextTick()
  await new Promise(r => setTimeout(r, 0))
}
const game = { id: 'gba:aa', title: 'Pocket Quest', colour: '#123456' } as LibraryGame
const quick = {
  slot: 2,
  kind: 'numbered' as const,
  size: 10,
  savedAt: 1,
  thumbUrl: null,
  outdated: false,
}

/** The slot in the game details' list (SlotList's `Game` form), its «…» Menu's button. */
async function slot(outdated = false, onPlay: (slot: number) => void = vi.fn()) {
  const onDeleted = vi.fn()
  i18n.global.locale.value = 'en'
  await scope(() => [
    h(
      SlotList<typeof quick>,
      {
        items: [{ ...quick, outdated }],
        itemKey: (q: typeof quick) => q.slot,
        form: SlotListForm.Game,
      },
      {
        row: ({ item }: { item: typeof quick }) =>
          h(SaveSlot, { game, quick: item, device: 'desk', onPlay, onDeleted }),
      },
    ),
  ])
  const more = document.querySelector<HTMLElement>('button[aria-haspopup="menu"]')!
  return { onDeleted, more }
}

/** Opens the «…» Menu and chooses its item `n` (0 = Export, 1 = Delete). */
async function choose(more: HTMLElement, n: number) {
  more.focus()
  dispatchNav('confirm')
  await settle()
  document.querySelectorAll<HTMLElement>('[role="menuitem"]')[n]!.focus()
  dispatchNav('confirm')
  await settle()
}

beforeEach(() => vi.clearAllMocks())

describe('SaveSlot', () => {
  it('a delete that fails says so and does not tell the panel the slot is gone', async () => {
    bridge.deleteQuick.mockRejectedValue(new Error('locked'))
    const { onDeleted, more } = await slot()
    await choose(more, 1)
    expect(bridge.deleteQuick).toHaveBeenCalledWith('gba:aa', 2)
    expect(bridge.fail).toHaveBeenCalled()
    expect(onDeleted).not.toHaveBeenCalled()
  })

  it('a delete that works tells the panel which slot went', async () => {
    bridge.deleteQuick.mockResolvedValue(undefined)
    const { onDeleted, more } = await slot()
    await choose(more, 1)
    expect(onDeleted).toHaveBeenCalledWith(2)
  })

  it("the «…» turns while the Menu's export runs, and stops when it ends", async () => {
    let done: (v: boolean) => void = () => {}
    bridge.exportIt.mockReturnValue(new Promise<boolean>(r => (done = r)))
    const { more } = await slot()
    await choose(more, 0)
    expect(more.getAttribute('aria-busy')).toBe('true')
    done(true)
    await settle()
    expect(more.getAttribute('aria-busy')).toBeNull()
    expect(bridge.notify).toHaveBeenCalled()
  })

  it('a slot an older core made says why in its «…» menu, the note every device reads', async () => {
    const { more } = await slot(true)
    more.focus()
    dispatchNav('confirm')
    await settle()
    const menu = document.querySelector<HTMLElement>('[role="menu"]')!
    const note = document.getElementById(menu.getAttribute('aria-describedby')!)
    expect(note?.textContent?.trim()).toBe(
      'Made with an older version of the emulator. It might not load.',
    )
  })

  it('the row opens the slot’s details, which play it', async () => {
    const onPlay = vi.fn()
    await slot(false, onPlay)
    document.querySelector<HTMLElement>('[data-slot="ed-slotrow__hit"]')!.click()
    await settle()
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!
    expect(dialog.textContent).toContain('Slot 2')
    const play = [...dialog.querySelectorAll<HTMLElement>('button')].find(b =>
      b.textContent?.includes('Play from here'),
    )!
    play.click()
    await settle()
    expect(onPlay).toHaveBeenCalledWith(2)
  })

  it('Start (nav.ts’s `more`) on the row opens its «…» Menu', async () => {
    await slot()
    document.querySelector<HTMLElement>('[data-slot="ed-slotrow__hit"]')!.focus()
    dispatchNav('more')
    await settle()
    expect(document.querySelector('[role="menu"]')).not.toBeNull()
  })

  it('a slot that loads has no note in its menu', async () => {
    const { more } = await slot()
    more.focus()
    dispatchNav('confirm')
    await settle()
    expect(document.querySelector('[role="menu"]')?.hasAttribute('aria-describedby')).toBe(false)
  })
})

describe('SaveSlot’s tags', () => {
  const row = (slot: number, kind: QuickSave['kind'], autoEvery: string | null = '5min') =>
    mount(SaveSlot, {
      props: { game, quick: { ...quick, slot, kind }, device: 'desk', autoEvery },
      global: { provide: { [DS_TEXTS as symbol]: dsTexts } },
    }).text()

  it('tags the automatic slot with its period and the quick one «Rapido»', () => {
    const t = i18n.global.t
    expect(row(0, 'auto')).toContain(t('settings.saves.autoq.option.5min'))
    expect(row(0, 'auto', null)).not.toContain(t('settings.saves.autoq.option.5min'))
    expect(row(1, 'quick')).toContain(t('qm.quickBadge'))
    expect(row(2, 'numbered')).not.toContain(t('qm.quickBadge'))
  })
})
