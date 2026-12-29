// «Disposizione degli schermi»: one choice over the cycle's first layout.
import { shallowMount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import type { SettingEntry, SettingRow, SettingsSchema } from '@/emu'
import { i18n } from '@/i18n'
import OpeningLayoutRow from './OpeningLayoutRow.vue'
import SettingRowView from './SettingRow.vue'

vi.mock('@/emu', () => ({ emu: {} }))

const entry = {
  key: 'screens.cycle',
  kind: { type: 'multi', options: ['vertical', 'auto', 'side'] },
  default: ['auto', 'side'],
} as unknown as SettingEntry

const shown = (value: string[], hasCustom: boolean) =>
  shallowMount(OpeningLayoutRow, {
    props: {
      entry: {
        key: 'screens.cycle',
        kind: { type: 'multi', options: ['auto', 'side', 'custom'] },
        default: ['auto', 'side'],
      } as unknown as SettingEntry,
      row: { key: 'screens.cycle', value } as unknown as SettingRow,
      schema: {} as SettingsSchema,
      level: 'global',
      levelName: () => '',
      scoped: false,
      hasCustom,
    },
    global: { plugins: [i18n] },
  })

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

describe('OpeningLayoutRow and «Personalizzata»', () => {
  const options = (w: ReturnType<typeof shown>) => {
    const k = w.findComponent(SettingRowView).props('entry').kind
    return k.type === 'choice' ? k.options : []
  }

  it('neither offers it nor shows it with no custom layout saved', () => {
    const w = shown(['custom', 'side', 'auto'], false)
    expect(options(w)).toEqual(['auto', 'side'])
    // The game skips it, and opens on the next one.
    expect(w.findComponent(SettingRowView).props('row')?.value).toBe('side')
    w.findComponent(SettingRowView).vm.$emit('set', 'auto')
    expect(w.emitted('set')).toEqual([[['auto', 'custom', 'side']]])
  })

  it('offers it and shows it with one saved', () => {
    const w = shown(['custom', 'side'], true)
    expect(options(w)).toEqual(['auto', 'side', 'custom'])
    expect(w.findComponent(SettingRowView).props('row')?.value).toBe('custom')
  })
})
