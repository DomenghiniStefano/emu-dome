// A quick save's row in a game's details: the tags beside its name (a03-029).
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import type { LibraryGame, QuickSave } from '@/emu'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import SaveSlot from './SaveSlot.vue'

vi.mock('@/emu', () => ({
  emu: { saves: {} },
  isAutoSlot: (s: number) => s === 0,
  AUTO_SLOT: 0,
}))

vi.mock('@/composables/useToasts', () => ({
  useToasts: () => ({ notify: vi.fn() }),
  useErrorSink: () => vi.fn(),
}))

const game = { id: 'gba:abc', title: 'Quest', console: 'gba' } as unknown as LibraryGame
const row = (slot: number, kind: QuickSave['kind'], autoEvery: string | null = '5min') =>
  mount(SaveSlot, {
    props: {
      game,
      quick: { slot, kind, savedAt: 1, size: 1, thumbUrl: null, outdated: false },
      device: 'desk',
      autoEvery,
    },
    global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
  }).text()

describe('SaveSlot’s tags', () => {
  it('tags the automatic slot with its period and the quick one «Rapido»', () => {
    const t = i18n.global.t
    expect(row(0, 'auto')).toContain(t('settings.saves.autoq.option.5min'))
    expect(row(0, 'auto', null)).not.toContain(t('settings.saves.autoq.option.5min'))
    expect(row(1, 'quick')).toContain(t('qm.quickBadge'))
    expect(row(2, 'numbered')).not.toContain(t('qm.quickBadge'))
  })
})
