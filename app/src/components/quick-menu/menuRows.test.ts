// #475: the rows the quick menu gained, walked with the controller in their real containers: the
// G09 cards (a choice and a slider) in QuickSettings, and the «Controlli» page's rows (the
// controller's settings «in prova», the touch controls' set for this device) in ControlsPage.
import { config } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, reactive } from 'vue'
import type { SettingEntry, SettingRow, SettingsSchema, SettingValue } from '@/emu'
import { i18n } from '@/i18n'
import { createToasts, provideToasts } from '@/composables/useToasts'
import { dispatchNav } from '@/nav'
import { place, scope, useNavHarness } from '@/design-system/components/navHarness'
import { QuickSettings } from '@/design-system/components/quick-settings'
import ControlsPage from './ControlsPage.vue'
import ScreenCardView from './ScreenCard.vue'
import { settingCard } from './screenCards'

vi.mock('@/emu', () => ({
  emu: { settings: { backgroundName: () => Promise.resolve(null) } },
}))

useNavHarness()
config.global.plugins = [i18n]

const entry = (key: string, kind: SettingEntry['kind'], extra: Partial<SettingEntry> = {}) =>
  ({
    key,
    page: key.split('.')[0],
    kind,
    default: null,
    levels: ['global', 'console', 'game', 'session'],
    perDevice: false,
    platform: 'all',
    phase: 0,
    hiddenOptions: [],
    synonyms: [],
    mostUsed: false,
    needsNativeVideo: false,
    unsupportedConsoles: [],
    consoles: ['gb', 'gbc', 'gba', 'nds', '3ds'],
    wired: true,
    ...extra,
  }) as unknown as SettingEntry

/** Where the focus went, in order (not only where it ended). */
function focusLog() {
  const log: string[] = []
  document.addEventListener('focusin', e => {
    const el = e.target as HTMLElement
    const by = el.getAttribute('aria-labelledby')
    const named = by ? document.getElementById(by.split(' ')[0] ?? '')?.textContent : null
    log.push((el.getAttribute('aria-label') ?? named ?? el.textContent ?? '').trim() || el.tagName)
  })
  return log
}

/** Every row one under the other and its controls side by side (nav.ts moves by rects). */
function stack(root: HTMLElement) {
  const all = [
    ...root.querySelectorAll<HTMLElement>(
      'button, [role=slider], [role=switch], [role=radio], [role=combobox]',
    ),
  ]
  const rows = [...root.querySelectorAll('[data-slot="ed-setting"], [data-slot="ed-item"]')]
  all.forEach((el, i) => {
    const row = rows.findIndex(r => r.contains(el))
    const inRow = all.filter(o => rows[row]?.contains(o)).indexOf(el)
    place(el, row < 0 ? 0 : inRow * 20, row < 0 ? i * 100 : row * 100)
  })
  return all
}

describe('G09 cards gained (#475)', () => {
  it('walks down to a slider card and steps it with the controller, the value shown', async () => {
    const values = reactive<Record<string, SettingValue>>({
      'video.aspect': 'original',
      'fx.fxbright': 110,
    })
    const aspect = entry('video.aspect', {
      type: 'choice',
      style: 'list',
      options: ['original', '4_3', '16_9'],
      moreAtRuntime: false,
    })
    const bright = entry('fx.fxbright', {
      type: 'slider',
      min: 80,
      max: 150,
      step: 5,
      unit: 'percent',
    })
    const cards = () =>
      [aspect, bright].map(e =>
        settingCard({
          entry: e,
          row: { key: e.key, value: values[e.key], source: 'session', changed: true } as SettingRow,
          value: values[e.key] ?? null,
          reason: null,
          consoleName: 'Game Boy Advance',
          set: v => (values[e.key] = v),
        }),
      )
    const root = await scope(() => [
      h(QuickSettings, () => cards().map(c => h(ScreenCardView, { key: c.key, card: c }))),
    ])
    const log = focusLog()
    // Each card's ‹ › side by side, the second card under the first.
    const arrows = [...root.querySelectorAll<HTMLElement>('[data-slot="ed-input__action"]')]
    arrows.forEach((a, i) => place(a, (i % 2) * 100, Math.floor(i / 2) * 100))
    // The scope's first focus: the first card's › (its ‹ is at the list's start).
    expect(document.activeElement).toBe(arrows[1])
    dispatchNav('confirm')
    expect(values['video.aspect']).toBe('4_3')
    dispatchNav('down')
    dispatchNav('confirm')
    expect(values['fx.fxbright']).toBe(115)
    await Promise.resolve()
    expect(root.textContent).toContain('115%')
    dispatchNav('left')
    dispatchNav('confirm')
    expect(values['fx.fxbright']).toBe(110)
    // Out of the card again, upwards.
    dispatchNav('up')
    expect(log).toEqual([
      'Next value: Brightness',
      'Previous value: Brightness',
      'Previous value: Aspect ratio',
    ])
  })
})

describe('«Controlli» rows gained (#475)', () => {
  it('walks every row with the d-pad, in and out, and a choice changes with the controller', async () => {
    const schema = { device: 'phone', currentPhase: 4, entries: [] } as unknown as SettingsSchema
    const gyro = entry(
      'pad.gyro',
      {
        type: 'choice',
        style: 'list',
        options: ['controller', 'right_stick', 'off'],
        moreAtRuntime: false,
      },
      { levels: ['console', 'game', 'session'] },
    )
    const rumble = entry('pad.rumble', {
      type: 'slider',
      min: 0,
      max: 100,
      step: 10,
      unit: 'percent',
    })
    const thide = entry(
      'touch.thide',
      { type: 'choice', style: 'segments', options: ['never', '5s', '10s'], moreAtRuntime: false },
      { levels: ['global'] },
    )
    const tvib = entry('touch.tvib', { type: 'toggle' }, { levels: ['global'] })
    const row = (key: string, value: SettingValue) =>
      ({ key, value, source: 'global', changed: false }) as SettingRow
    const set = vi.fn()
    const setDevice = vi.fn()
    // App.vue's toasts, which a setting row reports to.
    const WithToasts = defineComponent({
      setup(_, { slots }) {
        provideToasts(createToasts())
        return () => slots.default?.()
      },
    })
    const root = await scope(() => [
      h(WithToasts, () =>
        h(ControlsPage, {
          controller: 'Xbox',
          entries: [rumble, gyro],
          rows: { 'pad.rumble': row('pad.rumble', 70), 'pad.gyro': row('pad.gyro', 'controller') },
          schema,
          modifier: 'south',
          shortcutCount: 3,
          touch: false,
          deviceEntries: [tvib, thide],
          deviceRows: {
            'touch.tvib': row('touch.tvib', true),
            'touch.thide': row('touch.thide', 'never'),
          },
          consoleId: 'gba',
          onSet: set,
          onSetDevice: setDevice,
        }),
      ),
    ])
    const log = focusLog()
    const items = stack(root)
    items[0]?.focus()
    for (let i = 0; i < items.length + 2; i++) dispatchNav('down')
    // Every row was passed through, the slider and the closed list not holding the focus.
    expect(log).toEqual(['Vibration', 'Gyroscope', 'Vibration', 'Never'])
    log.length = 0
    // Back up to the top: nothing traps the focus on the way.
    for (let i = 0; i < 4; i++) dispatchNav('up')
    expect(log.map(l => l.slice(0, 20))).toEqual([
      'Vibration',
      'Gyroscope',
      'Vibration',
      'Controller shortcuts',
    ])
    expect(document.activeElement).toBe(items[0])
    // The gyroscope's source reaches the core when the game opens again: its row says so after
    // its description (#475), the other rows do not.
    const desc = (key: string) =>
      root.querySelector(`[data-setting-key="${key}"]`)?.textContent ?? ''
    expect(desc('pad.gyro')).toContain(
      `${i18n.global.t('settings.pad.gyro.desc')} · ${i18n.global.t('qm.reopen')}`,
    )
    expect(desc('pad.rumble')).not.toContain(i18n.global.t('qm.reopen'))
    // The hiding of the touch controls, a Segmented: A picks the radio the focus is on (happy-dom
    // does not move Reka's roving focus, so the test moves it, as the Segmented's own test does).
    const radios = [...root.querySelectorAll<HTMLElement>('[data-slot="ed-seg__opt"]')]
    radios[1]?.focus()
    dispatchNav('confirm')
    await nextTick()
    expect(setDevice).toHaveBeenCalledWith('touch.thide', '5s')
  })
})
