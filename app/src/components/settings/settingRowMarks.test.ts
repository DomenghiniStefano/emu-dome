// The speeds on a settings row (Ridisegno 25g, catalogue style `marks`): a Slider with a mark per
// option on a settings page, the value still the option's id; the quick menu (`compact`) keeps
// its segments. The steps go through Reka's own key handling (the controller's right is sent to
// the thumb as ArrowRight by nav.ts).
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { createToasts, provideToasts } from '@/composables/useToasts'
import type { ConsoleId, SettingEntry, SettingsSchema, SettingValue } from '@/emu'
import { i18n } from '@/i18n'
import type { MessageKey } from '@/i18n/typed'
import { dispatchNav, useNavScope } from '@/nav'
import { track, useNavHarness } from '@/design-system/components/navHarness'
import { Slider } from '@/design-system/components/slider'
import SettingRow from './SettingRow.vue'

vi.mock('@/emu', () => ({ emu: { settings: { onChanged: () => Promise.resolve(() => {}) } } }))

useNavHarness()
beforeEach(() => {
  i18n.global.locale.value = 'en'
})

const entry = {
  key: 'speed.ffval',
  page: 'speed',
  kind: { type: 'choice', style: 'marks', options: ['2', '3', '4', 'max'] },
  default: '4',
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
} as unknown as SettingEntry
const schema = {
  device: 'desktop',
  currentPhase: 3,
  pages: ['speed'],
  groups: [],
  sections: [],
  entries: [entry],
} as unknown as SettingsSchema

const set = vi.fn()
async function show(compact = false, start: SettingValue = '4', held: MessageKey | null = null) {
  const value = ref<SettingValue>(start)
  set.mockReset()
  set.mockImplementation((v: SettingValue) => (value.value = v))
  const w = track(
    mount(
      defineComponent(() => {
        provideToasts(createToasts())
        const root = ref<HTMLElement | null>(null)
        useNavScope(root)
        return () =>
          h('div', { ref: root }, [
            h(SettingRow, {
              entry,
              row: { key: 'speed.ffval', value: value.value, source: 'global' } as never,
              schema,
              level: 'global',
              levelName: () => 'All games',
              scoped: false,
              console: null as ConsoleId | null,
              compact,
              held,
              onSet: set,
            }),
          ])
      }),
      { attachTo: document.body, global: { plugins: [i18n] } },
    ),
  )
  await flushPromises()
  return w
}
const thumb = () => document.querySelector<HTMLElement>('[role="slider"]')

describe('the speeds as a slider with marks', () => {
  it('one mark per option, the chosen one in words, named by the row', async () => {
    await show()
    const t = thumb()!
    expect(t.getAttribute('aria-valuemin')).toBe('0')
    expect(t.getAttribute('aria-valuemax')).toBe('3')
    expect(t.getAttribute('aria-valuenow')).toBe('2')
    expect(t.getAttribute('aria-valuetext')).toBe('4×')
    expect(document.querySelectorAll('[data-slot="ed-slider__ticks"] i')).toHaveLength(4)
    const title = document.getElementById(t.getAttribute('aria-labelledby')!)
    expect(title?.textContent).toBe(i18n.global.t('settings.speed.ffval.name'))
  })

  it('a step sets the option it lands on, by its id', async () => {
    const w = await show()
    w.findComponent(Slider).vm.$emit('commit', 3)
    await flushPromises()
    expect(set).toHaveBeenCalledWith('max')
    expect(thumb()!.getAttribute('aria-valuetext')).toBe('Maximum')
    w.findComponent(Slider).vm.$emit('commit', 0)
    expect(set).toHaveBeenLastCalledWith('2')
  })

  it('the d-pad steps one mark per press up to «Maximum»', async () => {
    await show()
    const t = thumb()!
    t.focus()
    dispatchNav('right')
    await flushPromises()
    expect(set).toHaveBeenCalledOnce()
    expect(set).toHaveBeenCalledWith('max')
    expect(t.getAttribute('aria-valuenow')).toBe('3')
    expect(t.getAttribute('aria-valuetext')).toBe('Maximum')
    dispatchNav('right')
    await flushPromises()
    expect(set).toHaveBeenCalledOnce()
    expect(t.getAttribute('aria-valuenow')).toBe('3')
  })

  it('the arrow keys step it as well', async () => {
    await show()
    const t = thumb()!
    t.focus()
    const key = (k: string) =>
      t.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
    key('ArrowLeft')
    await flushPromises()
    expect(set).toHaveBeenLastCalledWith('3')
    expect(t.getAttribute('aria-valuenow')).toBe('1')
    key('ArrowRight')
    await flushPromises()
    key('ArrowRight')
    await flushPromises()
    expect(set).toHaveBeenLastCalledWith('max')
    expect(t.getAttribute('aria-valuenow')).toBe('3')
    expect(t.getAttribute('aria-valuetext')).toBe('Maximum')
  })

  it('a value outside the options keeps its own words', async () => {
    await show(false, '8')
    expect(thumb()!.getAttribute('aria-valuetext')).toBe('8')
  })

  it('the words follow the thumb; a refused change goes back to the stored mark', async () => {
    const w = await show()
    set.mockImplementation(() => {})
    const t = thumb()!
    t.focus()
    w.findComponent(Slider).vm.$emit('update:modelValue', 3)
    await flushPromises()
    // While it is dragged, the words follow the thumb.
    expect(t.getAttribute('aria-valuetext')).toBe('Maximum')
    w.findComponent(Slider).vm.$emit('commit', 3)
    await flushPromises()
    expect(set).toHaveBeenCalledWith('max')
    expect(t.getAttribute('aria-valuenow')).toBe('2')
    expect(t.getAttribute('aria-valuetext')).toBe('4×')
  })

  it('the quick menu keeps the segments', async () => {
    await show(true)
    expect(thumb()).toBeNull()
    expect(document.querySelectorAll('[data-slot="ed-seg"] [role="radio"]')).toHaveLength(4)
  })
})

describe('a row held from outside the settings (the quick menu)', () => {
  it('is locked with the reason it is given, whatever its level', async () => {
    const w = await show(false, '4', 'qm.layoutPhone.why')
    expect(w.text()).toContain(i18n.global.t('qm.layoutPhone.why'))
    expect(thumb()?.hasAttribute('data-disabled')).toBe(true)
  })
})
