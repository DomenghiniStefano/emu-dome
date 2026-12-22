// A short choice on a settings row, side by side or one per line (useSegmentsFit.ts): the layout is
// stubbed, each option 10 per letter wide, the row `room` wide.
import { flushPromises, mount } from '@vue/test-utils'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { createToasts, provideToasts } from '@/composables/useToasts'
import type { ConsoleId, SettingEntry, SettingsSchema, SettingValue } from '@/emu'
import { i18n } from '@/i18n'
import { dispatchNav, useNavScope } from '@/nav'
import { nextMillisecond, place, track, useNavHarness } from '@/design-system/components/navHarness'
import SettingRow from './SettingRow.vue'

vi.mock('@/emu', () => ({ emu: { settings: { onChanged: () => Promise.resolve(() => {}) } } }))

useNavHarness()

let room = 1000
const observers = new Set<() => void>()
const SEG = '[data-slot="ed-seg"]'
const RADIO = '[data-slot="ed-radio-group"]'
const widths = ['clientWidth', 'scrollWidth'] as const
const real = widths.map(w => Object.getOwnPropertyDescriptor(Element.prototype, w))

beforeAll(() => {
  const letters = (el: Element) =>
    el.matches(SEG) ? (el.textContent ?? '').replace(/\s+/g, '').length * 10 : 0
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get: () => room,
  })
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
    configurable: true,
    get(this: Element) {
      return Math.max(room, letters(this))
    },
  })
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private cb: () => void) {}
      observe() {
        observers.add(this.cb)
      }
      disconnect() {
        observers.delete(this.cb)
      }
    },
  )
})
afterAll(() => {
  vi.unstubAllGlobals()
  widths.forEach((w, i) => {
    Reflect.deleteProperty(HTMLElement.prototype, w)
    const d = real[i]
    if (d) Object.defineProperty(Element.prototype, w, d)
  })
})
beforeEach(() => {
  room = 1000
  i18n.global.locale.value = 'en'
})

/** The phone turned (or its text resized): the row's width, then the observer's call. */
async function turn(width: number) {
  room = width
  for (const cb of [...observers]) cb()
  await flushPromises()
}

const entry = {
  key: 'saves.rtc',
  page: 'saves',
  kind: { type: 'choice', style: 'segments', options: ['real', 'offset', 'fixed'] },
  default: 'real',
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
const schemaOf = (device: 'phone' | 'desktop') =>
  ({
    device,
    currentPhase: 3,
    pages: ['saves'],
    groups: [],
    sections: [],
    entries: [entry],
  }) as unknown as SettingsSchema

const value = ref<SettingValue>('real')
const set = vi.fn((v: SettingValue) => (value.value = v))
async function show(device: 'phone' | 'desktop' = 'phone', over: Partial<SettingEntry> = {}) {
  value.value = 'real'
  set.mockClear()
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
              row: { key: 'saves.rtc', value: value.value, source: 'global' } as never,
              schema: schemaOf(device),
              level: 'global',
              levelName: () => 'All games',
              scoped: false,
              console: null as ConsoleId | null,
              onSet: set,
            }),
          ])
      }),
      { attachTo: document.body, global: { plugins: [i18n] } },
    ),
  )
  await flushPromises()
  nextMillisecond()
}
const one = (s: string) => document.querySelector<HTMLElement>(s)
const radios = () => [...document.querySelectorAll<HTMLInputElement>('input[type="radio"]')]
const words = () =>
  ['real', 'offset', 'fixed'].map(o => i18n.global.t(`settings.saves.rtc.option.${o}`))

describe('useSegmentsFit', () => {
  it('side by side while they fit; one per line when they do not, the same options, name and description', async () => {
    await show()
    expect(one(SEG)).not.toBeNull()
    const label = one(SEG)!.getAttribute('aria-label')
    await turn(100)
    expect(one(SEG)).toBeNull()
    const group = one(RADIO)!
    expect(group.getAttribute('aria-label')).toBe(label)
    expect(
      document.getElementById(group.getAttribute('aria-describedby')!.split(' ')[0]!),
    ).not.toBe(null)
    expect(radios().map(r => r.value)).toEqual(['real', 'offset', 'fixed'])
    expect(radios().map(r => r.closest('label')!.textContent!.trim())).toEqual(words())
    expect(radios().map(r => r.checked)).toEqual([true, false, false])
  })

  it('too narrow from the start: one per line at once; on a computer never', async () => {
    room = 100
    await show()
    expect(one(RADIO)).not.toBeNull()
    document.body.innerHTML = ''
    await show('desktop')
    expect(one(SEG)).not.toBeNull()
    expect(one(RADIO)).toBeNull()
  })

  it('one per line, the controller moves the focus and A chooses', async () => {
    room = 100
    await show()
    radios().forEach((r, i) => place(r, 0, i * 20))
    radios()[0]!.focus()
    dispatchNav('down')
    await flushPromises()
    expect(document.activeElement).toBe(radios()[1])
    expect(set).not.toHaveBeenCalled()
    dispatchNav('confirm')
    await flushPromises()
    expect(set).toHaveBeenCalledExactlyOnceWith('offset')
    expect(radios().map(r => r.checked)).toEqual([false, true, false])
  })

  it('turned and back, the focus stays on the chosen option; the same width changes nothing', async () => {
    await show()
    one(`${SEG} [aria-checked="true"]`)!.focus()
    await turn(100)
    expect(document.activeElement).toBe(radios()[0])
    const group = one(RADIO)
    await turn(100)
    await turn(110)
    expect(one(RADIO)).toBe(group)
    await turn(1000)
    expect(one(RADIO)).toBeNull()
    expect(document.activeElement).toBe(one(`${SEG} [aria-checked="true"]`))
  })

  it('the language changes the words: measured again, both ways', async () => {
    // «Reduce motion»: its words are longer in one language (the clock's happen to be equal).
    const options = ['system', 'on', 'off']
    const letters = () =>
      options
        .map(o => i18n.global.t(`settings.a11y.motion.option.${o}`))
        .join('')
        .replace(/\s+/g, '').length * 10
    const en = letters()
    i18n.global.locale.value = 'it'
    const it = letters()
    expect(en).not.toBe(it)
    const [short, long] = en < it ? (['en', 'it'] as const) : (['it', 'en'] as const)
    // Room for the shorter words only.
    i18n.global.locale.value = short
    room = Math.min(en, it) + 5
    await show('phone', {
      key: 'a11y.motion',
      kind: { type: 'choice', style: 'segments', options, moreAtRuntime: false },
    })
    expect(one(SEG)).not.toBeNull()
    i18n.global.locale.value = long
    await flushPromises()
    expect(one(RADIO)).not.toBeNull()
    i18n.global.locale.value = short
    await flushPromises()
    expect(one(SEG)).not.toBeNull()
  })

  it('a row not there yet stays unavailable one per line, its reason tied to it', async () => {
    room = 100
    await show('phone', { wired: false })
    expect(radios().every(r => r.disabled)).toBe(true)
    const described = one(RADIO)!.getAttribute('aria-describedby')!.split(' ')
    expect(described.map(i => document.getElementById(i)?.textContent?.trim())).toContain(
      'Coming soon',
    )
  })
})
