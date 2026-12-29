// A list on a settings row (Ridisegno 25g): on the phone its field opens the sheet of options
// (SelectSheet), not the popup list; elsewhere, and in the quick menu (`compact`), the list.
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { createToasts, provideToasts } from '@/composables/useToasts'
import type { ConsoleId, SettingEntry, SettingsSchema, SettingValue } from '@/emu'
import { i18n } from '@/i18n'
import { dispatchNav, useNavScope } from '@/nav'
import { nextMillisecond, track, useNavHarness } from '@/design-system/components/navHarness'
import SettingRow from './SettingRow.vue'

vi.mock('@/emu', () => ({ emu: { settings: { onChanged: () => Promise.resolve(() => {}) } } }))

useNavHarness()
beforeEach(() => {
  i18n.global.locale.value = 'en'
})

const entry = {
  key: 'saves.resume',
  page: 'saves',
  kind: { type: 'choice', style: 'list', options: ['ask', 'always', 'ingame'] },
  default: 'ask',
  levels: ['default', 'global'],
  perDevice: false,
  platform: 'all',
  phase: 0,
  hiddenOptions: [],
  unavailableOptions: [],
  synonyms: [],
  mostUsed: false,
  needsNativeVideo: false,
  wired: true,
  unsupportedConsoles: [],
  consoles: ['gb', 'gbc', 'gba', 'nds', '3ds'],
  nextGame: true,
} as unknown as SettingEntry
// a11-214: the one segmented choice the phone draws as a sheet.
const autoq = {
  key: 'saves.autoq',
  kind: { type: 'choice', style: 'segments', options: ['1min', '5min', 'never'] },
  nextGame: false,
} as unknown as Partial<SettingEntry>
const schemaOf = (device: 'phone' | 'desktop') =>
  ({
    device,
    currentPhase: 3,
    pages: ['saves'],
    groups: [],
    sections: [],
    entries: [entry],
  }) as unknown as SettingsSchema

const value = ref<SettingValue>('ask')
const set = vi.fn((v: SettingValue) => (value.value = v))
const reset = vi.fn()
async function show(
  device: 'phone' | 'desktop' = 'phone',
  over: Partial<SettingEntry> = {},
  compact = false,
  start: SettingValue = 'ask',
) {
  value.value = start
  set.mockClear()
  reset.mockClear()
  track(
    mount(
      defineComponent(() => {
        provideToasts(createToasts())
        const root = ref<HTMLElement | null>(null)
        useNavScope(root)
        return () =>
          h('div', { ref: root }, [
            h(SettingRow, {
              entry: { ...entry, ...over } as SettingEntry,
              row: { key: 'saves.resume', value: value.value, source: 'global' } as never,
              schema: schemaOf(device),
              level: 'global',
              levelName: () => 'All games',
              scoped: false,
              console: null as ConsoleId | null,
              compact,
              onSet: set,
              onReset: reset,
            }),
          ])
      }),
      { attachTo: document.body, global: { plugins: [i18n] } },
    ),
  )
  await flushPromises()
  nextMillisecond()
  const field = document.querySelector<HTMLElement>(
    '[data-slot="ed-select"], [data-slot="ed-select-row"]',
  )!
  field.focus()
  return field
}
const dialog = () => document.querySelector('[role="dialog"]')
const radio = (v: string) =>
  document.querySelector<HTMLInputElement>(`[role="dialog"] input[type="radio"][value="${v}"]`)!
const name = () => i18n.global.t('settings.saves.resume.name')

describe('a list row on the phone', () => {
  it('A opens the sheet named after the row, on the chosen option', async () => {
    const field = await show()
    expect(field.getAttribute('aria-haspopup')).toBe('dialog')
    dispatchNav('confirm')
    await flushPromises()
    expect(dialog()?.textContent).toContain(name())
    expect(document.activeElement).toBe(radio('ask'))
  })

  it('a choice sets it, closes the sheet and gives the focus back to the row', async () => {
    const field = await show()
    dispatchNav('confirm')
    await flushPromises()
    nextMillisecond()
    radio('always').focus()
    dispatchNav('confirm')
    await flushPromises()
    expect(set).toHaveBeenCalledWith('always')
    expect(dialog()).toBeNull()
    expect(document.activeElement).toBe(field)
  })

  it('B closes it and sets nothing', async () => {
    const field = await show()
    dispatchNav('confirm')
    await flushPromises()
    dispatchNav('back')
    await flushPromises()
    expect(dialog()).toBeNull()
    expect(set).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(field)
  })

  it('the Kit phone row: the name, the chosen option under it (with «vale dal prossimo avvio»), the chevron at the right', async () => {
    const field = await show()
    const row = field.closest<HTMLElement>('[data-slot="ed-setting"]')!
    expect(row.tagName).toBe('LABEL')
    const chosen = row.querySelector<HTMLElement>('[data-slot="ed-setting__chosen"]')!
    // The option's words (its radio's in the sheet), then the line of a row read when a game starts (a11-037); no
    // description: the phone's list row is the name and its value (a11-007, a11-009).
    expect(chosen.textContent?.trim()).toBe('Ask · takes effect the next time a game starts')
    const title = row.querySelector('[data-slot="ed-setting__title"]')!
    expect(title.compareDocumentPosition(chosen) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(row.querySelector('[data-slot="ed-setting__desc"]')).toBeNull()
    expect(field.textContent).toBe('')
    expect(field.querySelector('svg')).not.toBeNull()
    expect(field.getAttribute('aria-describedby')?.split(' ')).toContain(chosen.id)
    expect(document.getElementById(field.getAttribute('aria-labelledby')!)?.textContent).toBe(
      name(),
    )
  })

  it('a press anywhere on the row opens the sheet; «Reset» only resets', async () => {
    const field = await show('phone', {}, false, 'always')
    const row = field.closest<HTMLElement>('[data-slot="ed-setting"]')!
    row.querySelector<HTMLElement>('[data-slot="ed-setting__title"]')!.click()
    await flushPromises()
    expect(dialog()).not.toBeNull()
    dispatchNav('back')
    await flushPromises()
    expect(dialog()).toBeNull()
    const resetButton = [...row.querySelectorAll('button')].find(b => b !== field)!
    // A browser does not send a press on a button inside a <label> to the label's control;
    // happy-dom does: that half is checked headless (Ridisegno 25g report).
    resetButton.click()
    await flushPromises()
    expect(reset).toHaveBeenCalledOnce()
  })

  it('a value outside the options is shown as it is', async () => {
    const field = await show('phone', {}, false, 'gone')
    const row = field.closest<HTMLElement>('[data-slot="ed-setting"]')!
    expect(row.querySelector('[data-slot="ed-setting__chosen"]')?.textContent?.trim()).toBe(
      'gone · takes effect the next time a game starts',
    )
  })

  it('locked: it does not open, the reason stays on the row', async () => {
    const field = await show('phone', { platform: 'desktop' } as Partial<SettingEntry>)
    field.click()
    field.closest<HTMLElement>('[data-slot="ed-setting"]')!.click()
    await flushPromises()
    expect(dialog()).toBeNull()
    expect(document.body.textContent).toContain(i18n.global.t('settingsUi.lockedDesktop'))
  })

  it.each([
    ['on the computer', 'desktop', false],
    ['in the quick menu', 'phone', true],
  ] as const)('%s: the popup list, no sheet', async (_, device, compact) => {
    const field = await show(device, {}, compact)
    expect(field.getAttribute('role')).toBe('combobox')
    expect(field.getAttribute('aria-haspopup')).not.toBe('dialog')
  })
})

describe('the quick save interval on the phone', () => {
  it('is a row that opens a sheet, not radios', async () => {
    await show('phone', autoq, false, '5min')
    expect(document.querySelector('[data-slot="ed-select-row"]')).not.toBeNull()
    expect(document.querySelector('[role="radio"]')).toBeNull()
  })
})
