// «Lento e Veloce (scorciatoie)» (a11-049, a11-050): `speed.slow` and `speed.ffval` on one range.
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SettingEntry, SettingRow } from '@/emu'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import SpeedRangeRow from './SpeedRangeRow.vue'

vi.mock('@/emu', () => ({ emu: {} }))

const choice = (key: string, options: string[], def: string) =>
  ({
    key,
    page: 'speed',
    kind: { type: 'choice', style: 'marks', options },
    default: def,
    levels: ['default', 'global', 'console', 'game'],
  }) as unknown as SettingEntry
const SLOW = choice('speed.slow', ['0.25', '0.5', '0.75'], '0.5')
const FAST = choice('speed.ffval', ['2', '3', '4', 'max'], '2')
const row = (key: string, value: string, source: string) =>
  ({ key, value, source, changed: source !== 'default' }) as unknown as SettingRow

beforeEach(() => {
  i18n.global.locale.value = 'en'
})
afterEach(() => {
  document.body.innerHTML = ''
  vi.useRealTimers()
})

function show(slowRow: SettingRow, fastRow: SettingRow) {
  return mount(SpeedRangeRow, {
    props: { slow: SLOW, fast: FAST, slowRow, fastRow, level: 'global' },
    attachTo: document.body,
    global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
  })
}

describe('SpeedRangeRow', () => {
  it('one row, two knobs on the two settings’ values, each written to its own setting', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const w = show(row('speed.slow', '0.25', 'default'), row('speed.ffval', '4', 'default'))
    expect(w.text()).toContain(i18n.global.t('settingsUi.speedRange.name'))
    const [slow, fast] = w.findAll('[role="slider"]')
    expect(slow!.attributes('aria-valuetext')).toContain('0.25×')
    expect(fast!.attributes('aria-valuetext')).toContain('4×')
    fast!.element.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true }),
    )
    vi.advanceTimersByTime(600)
    expect(w.emitted('set')).toEqual([['speed.ffval', 'max']])
    expect(w.find('[data-slot="ed-setting__mark"]').exists()).toBe(false)
  })

  it('set at the page’s level: «Modificato»; its reset resets only what was set there', async () => {
    const w = show(row('speed.slow', '0.75', 'global'), row('speed.ffval', '2', 'default'))
    expect(w.find('[data-slot="ed-setting__mark"]').exists()).toBe(true)
    const reset = w.find('[data-slot="ed-setting__origin"] button')
    expect(reset.exists()).toBe(true)
    await reset.trigger('click')
    expect(w.emitted('reset')).toEqual([['speed.slow']])
  })

  it('found by a search for either speed: both keys on the row, and the ring', () => {
    const w = mount(SpeedRangeRow, {
      props: {
        slow: SLOW,
        fast: FAST,
        slowRow: row('speed.slow', '0.5', 'default'),
        fastRow: row('speed.ffval', '2', 'default'),
        level: 'global',
        highlighted: true,
      },
      attachTo: document.body,
      global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
    })
    const el = document.querySelector<HTMLElement>('[data-setting-keys~="speed.slow"]')!
    expect(el.matches('[data-setting-keys~="speed.ffval"]')).toBe(true)
    expect(el.querySelector('[data-slot="ed-setting"]')?.className ?? el.className).toContain(
      'inset-ring-ink',
    )
    w.unmount()
  })
})
