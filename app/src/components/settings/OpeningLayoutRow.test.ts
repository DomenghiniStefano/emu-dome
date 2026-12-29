// «Disposizione degli schermi»: one choice over the cycle's first layout.
import { shallowMount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import type { SettingEntry, SettingsSchema } from '@/emu'
import { i18n } from '@/i18n'
import OpeningLayoutRow from './OpeningLayoutRow.vue'
import SettingRowView from './SettingRow.vue'

vi.mock('@/emu', () => ({ emu: {} }))

const entry = {
  key: 'screens.cycle',
  kind: { type: 'multi', options: ['vertical', 'auto', 'side'] },
  default: ['auto', 'side'],
} as unknown as SettingEntry

describe('OpeningLayoutRow', () => {
  it('shows the cycle’s first layout and turns the cycle to start at the chosen one', () => {
    const w = shallowMount(OpeningLayoutRow, {
      props: {
        entry,
        row: undefined,
        schema: {} as SettingsSchema,
        level: 'global',
        levelName: () => '',
        scoped: false,
      },
      global: { plugins: [i18n] },
    })
    const row = w.findComponent(SettingRowView)
    expect(row.props('entry').default).toBe('auto')
    row.vm.$emit('set', 'side')
    expect(w.emitted('set')).toEqual([[['side', 'auto']]])
  })
})
