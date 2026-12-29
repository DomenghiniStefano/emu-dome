import { mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import type { SettingEntry, SettingsSchema } from '@/emu'
import { i18n } from '@/i18n'
import { useSearchSources } from './useSearchSources'

const ALL = ['cores.mgbaall', 'cores.mdsall', 'cores.azall']
const entry = (key: string, page: string) =>
  ({
    key,
    page,
    kind: { type: 'action' },
    default: null,
    phase: 1,
    platform: 'all',
    synonyms: [],
  }) as unknown as SettingEntry

const schema = {
  device: 'desktop',
  currentPhase: 1,
  pages: ['engine', 'audio'],
  groups: [],
  sections: [
    { page: 'engine', id: 'mgba', keys: ['cores.mgbaall'] },
    { page: 'engine', id: 'melonds', keys: ['cores.mdsall'] },
    { page: 'engine', id: 'azahar', keys: ['cores.azall'] },
    { page: 'audio', id: 'audio', keys: ['audio.vol'] },
  ],
  entries: [...ALL.map(k => entry(k, 'engine')), entry('audio.vol', 'audio')],
} as unknown as SettingsSchema

vi.mock('@/emu', () => ({
  emu: {
    settings: { schema: () => Promise.resolve(schema), page: () => Promise.resolve([]) },
    controls: {
      pads: () => Promise.resolve(connected),
      bindings: () =>
        Promise.resolve({
          combos: [{ hotkey: 'save', pos: 'north', status: 'ready' }],
          modifier: 'l3',
        }),
    },
  },
}))

const connected: { family: string }[] = []

// A phone: no physical keyboard.
vi.mock('@/composables/useKeyboardKeys', async () => {
  const { ref } = await import('vue')
  return { useKeyboardKeys: () => ref(false) }
})

const before = i18n.global.locale.value
afterEach(() => (i18n.global.locale.value = before))

it('says the block a setting is in, unless its title only repeats the page’s', async () => {
  i18n.global.locale.value = 'it'
  let sources!: ReturnType<typeof useSearchSources>
  mount(
    defineComponent(() => {
      sources = useSearchSources()
      return () => h('div')
    }),
    { global: { plugins: [i18n] } },
  )
  await sources.load()
  const found = (query: string) =>
    sources.resultsFor(query).settings.map(s => `${s.name} · ${s.where}`)
  expect(found('tutte le opzioni').sort()).toEqual([
    'Tutte le opzioni · Impostazioni › Motore di emulazione › Azahar',
    'Tutte le opzioni · Impostazioni › Motore di emulazione › mGBA',
    'Tutte le opzioni · Impostazioni › Motore di emulazione › melonDS DS',
  ])
  expect(found('volume')).toEqual([expect.stringMatching(/ · Impostazioni › Audio$/)])
})

it('shows an action’s combo only with a controller connected (no keyboard on a phone)', async () => {
  let sources!: ReturnType<typeof useSearchSources>
  mount(
    defineComponent(() => {
      sources = useSearchSources()
      return () => h('div')
    }),
    { global: { plugins: [i18n] } },
  )
  const saveKeys = async () => {
    await sources.load()
    return sources.resultsFor(i18n.global.t('controls.hotkey.save')).actions[0]!.keys
  }
  expect(await saveKeys()).toEqual([])
  connected.push({ family: 'generic' })
  expect((await saveKeys()).length).toBe(2)
})
