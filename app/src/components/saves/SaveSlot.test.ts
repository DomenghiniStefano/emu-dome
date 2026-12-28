import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import { config } from '@vue/test-utils'
import { dispatchNav } from '@/nav'
import type { LibraryGame } from '@/emu'
import { i18n } from '@/i18n'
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
  isAutoSlot: () => false,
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
const quick = { slot: 2, size: 10, savedAt: 1, thumbUrl: null, outdated: false }

async function slot(outdated = false) {
  const onDeleted = vi.fn()
  i18n.global.locale.value = 'en'
  await scope(() => [
    h(SaveSlot, { game, quick: { ...quick, outdated }, device: 'desk', onDeleted }),
  ])
  const more = document.querySelector<HTMLElement>('button[aria-haspopup="menu"]')!
  return { onDeleted, more }
}

/** The slot as a row of the game details' list (SlotList's `Game` form). */
async function rowSlot(onPlay: (slot: number) => void) {
  i18n.global.locale.value = 'en'
  await scope(() => [
    h(
      SlotList<typeof quick>,
      { items: [quick], itemKey: (q: typeof quick) => q.slot, form: SlotListForm.Game },
      {
        row: ({ item }: { item: typeof quick }) =>
          h(SaveSlot, { game, quick: item, device: 'desk', row: true, onPlay }),
      },
    ),
  ])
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
      'Made with an older version of the emulator: it might not load.',
    )
  })

  it('as a row of the game details: the row opens the slot’s details', async () => {
    const onPlay = vi.fn()
    await rowSlot(onPlay)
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

  it('as a row: Start (nav.ts’s `more`) on it opens its «…» Menu', async () => {
    await rowSlot(vi.fn())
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
