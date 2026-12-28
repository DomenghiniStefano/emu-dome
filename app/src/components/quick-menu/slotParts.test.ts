import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { i18n } from '@/i18n'
import { AUTO_SLOT, type SlotInfo } from '@/emu'
import { track, useNavHarness } from '@/design-system/components/navHarness'
import AllSlots from './AllSlots.vue'
import BaseSaves from './BaseSaves.vue'
import SlotStripChoice from './SlotStripChoice.vue'

vi.mock('@/emu', () => ({ AUTO_SLOT: 0, isAutoSlot: (slot: number) => slot === 0 }))
useNavHarness()
const global = { plugins: [i18n] }
const at = (slot: number, savedAt: number | null): SlotInfo => ({ slot, savedAt, thumbUrl: null })
const slots = [at(AUTO_SLOT, 50), at(1, 30), at(2, null), at(3, 90)]

describe('the quick menu’s slots (Ridisegno 2 · 10)', () => {
  it('a slot’s name says its tag: the quick one «Rapido», the automatic one its period', () => {
    const strip = track(mount(SlotStripChoice, { props: { slots, chosen: 1, quick: 1 }, global }))
    const names = strip.findAll('[role="radio"]').map(r => r.attributes('aria-label'))
    expect(names.find(n => n?.startsWith('Slot 1'))).toContain('Quick')
    const all = track(
      mount(AllSlots, {
        props: { slots, chosen: 1, quick: 1, free: 2, autoEvery: '5min' },
        global,
      }),
    )
    const rows = all.findAll('[role="radio"]').map(r => r.attributes('aria-label') ?? '')
    expect(rows.length).toBe(4)
    expect(rows[1]).toContain(i18n.global.t('settings.saves.autoq.option.5min'))
    expect(rows.at(-1)).toContain('Slot 2')
  })

  it('«Annulla» takes Carica’s place while a load can be undone, named for its slot', async () => {
    const w = track(
      mount(BaseSaves, {
        props: { chosen: 1, info: at(1, 30), loadBlock: null, undoLoad: 1, phone: false },
        global,
      }),
    )
    const first = w.findAll('button')[0]
    expect(first?.attributes('aria-label')).toBe('Undo the load of slot 1')
    // The focus comes back to Carica's place when this button goes (QuickMenu, FocusMark.Load).
    expect(first?.attributes('data-qm-load')).toBe('')
    await first?.trigger('click')
    expect(w.emitted('undoLoad')).toHaveLength(1)
    expect(w.emitted('load')).toBeUndefined()
  })
})
