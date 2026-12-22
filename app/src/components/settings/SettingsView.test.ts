import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { createToasts, provideToasts } from '@/composables/useToasts'
import type { SettingEntry, SettingsSchema } from '@/emu'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { dispatchNav } from '@/nav'
import { useNavHarness } from '@/design-system/components/navHarness'
import SettingsView from './SettingsView.vue'

useNavHarness()

const entry = (key: string, page: string): SettingEntry =>
  ({
    key,
    page,
    kind: { type: 'toggle' },
    default: false,
    levels: ['default', 'global'],
    perDevice: false,
    platform: 'all',
    phase: 0,
    hiddenOptions: [],
    synonyms: [],
    mostUsed: false,
    needsNativeVideo: false,
    wired: true,
    unsupportedConsoles: [],
    consoles: ['gb', 'gbc', 'gba', 'nds', '3ds'],
  }) as unknown as SettingEntry

const SCHEMA = {
  device: 'phone',
  currentPhase: 1,
  pages: ['video', 'audio'],
  groups: [{ id: 'game', pages: ['video', 'audio'] }],
  sections: [
    { page: 'video', id: 'image', keys: ['video.fps'] },
    { page: 'audio', id: 'audio', keys: ['audio.ff'] },
  ],
  entries: [entry('video.fps', 'video'), entry('audio.ff', 'audio')],
} as unknown as SettingsSchema

const bridge = vi.hoisted(() => ({ set: vi.fn(() => Promise.resolve()) }))
vi.mock('@/emu', () => ({
  emu: {
    settings: {
      schema: () => Promise.resolve(SCHEMA),
      page: () => Promise.resolve([]),
      recent: () => Promise.resolve([]),
      set: bridge.set,
      reset: () => Promise.resolve(),
      gameScope: () => Promise.resolve(null),
      onChanged: () => Promise.resolve(() => {}),
    },
  },
}))
// The device and the TV layout, as each test sets them before it mounts the view.
const layout = vi.hoisted(() => ({ phone: true, tv: false }))
vi.mock('@/composables/useDeviceLayout', async importOriginal => {
  const { computed } = await import('vue')
  return {
    ...(await importOriginal<object>()),
    useDeviceLayout: () => ({ touchDensity: computed(() => layout.phone) }),
  }
})
vi.mock('@/composables/useUiMode', async importOriginal => ({
  ...(await importOriginal<object>()),
  uiMode: {
    get tv() {
      return layout.tv
    },
    pad: null,
    ask: null,
    confirm: 'right',
  },
}))
// «Controller e tastiera»: a page that draws a row of its own, as ControlsSticks does.
vi.mock('@/components/controls/ControlsView.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    default: defineComponent(
      () => () =>
        h('div', { 'data-setting-key': 'video.fps' }, [h('button', { id: 'hosted' }, 'Own row')]),
    ),
  }
})

function show(props: Record<string, unknown> = {}) {
  const w = mount(
    defineComponent(() => {
      provideToasts(createToasts())
      return () => h(SettingsView, { game: null, ...props })
    }),
    {
      attachTo: document.body,
      global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
    },
  )
  return w
}

beforeEach(() => {
  i18n.global.locale.value = 'en'
  layout.phone = true
  layout.tv = false
  bridge.set.mockClear()
})
afterEach(() => {
  document.body.innerHTML = ''
})

describe('SettingsView', () => {
  it('on the phone, a page picked from the list takes the focus (its way back)', async () => {
    const w = show()
    await flushPromises()
    const item = [...document.querySelectorAll<HTMLElement>('[data-slot="ed-item"]')].find(el =>
      el.textContent?.includes(i18n.global.t('settings.pages.audio.name')),
    )!
    item.focus()
    item.click()
    await flushPromises()
    await nextTick()
    expect(document.activeElement?.getAttribute('data-slot')).toBe('ed-hero__back')
    expect(document.activeElement?.textContent).toContain(i18n.global.t('settingsUi.title'))
    w.unmount()
  })

  it('a block that only repeats the page’s title keeps it for a screen reader alone', async () => {
    layout.phone = false
    const w = show()
    await flushPromises()
    const blockTitles = () =>
      [...document.querySelectorAll('h2')].map(el => [
        el.textContent?.trim(),
        !el.closest('[data-slot="ed-block__head"]'),
      ])
    const open = async (name: string) => {
      ;[...document.querySelectorAll<HTMLElement>('button')]
        .find(el => el.textContent?.trim().startsWith(name))!
        .click()
      await flushPromises()
      await nextTick()
    }
    const audio = i18n.global.t('settings.pages.audio.name')
    await open(i18n.global.t('settings.pages.video.name'))
    expect(blockTitles()).toContainEqual([i18n.global.t('settings.sections.video.image'), false])
    await open(audio)
    expect(blockTitles()).toContainEqual([audio, true])
    w.unmount()
  })

  it('in TV, ◀ ▶ on a hosted page’s row are left to that page', async () => {
    layout.phone = false
    layout.tv = true
    const w = show({ inControls: true })
    await flushPromises()
    const own = document.getElementById('hosted')!
    own.focus()
    dispatchNav('right')
    await flushPromises()
    expect(bridge.set).not.toHaveBeenCalled()
    w.unmount()
  })

  it('in TV, ◀ ▶ on a switch of a settings page flip it', async () => {
    layout.phone = false
    layout.tv = true
    const w = show()
    await flushPromises()
    await nextTick()
    const sw = document.querySelector<HTMLElement>('[data-setting-key] input')!
    sw.focus()
    dispatchNav('right')
    await flushPromises()
    expect(bridge.set).toHaveBeenCalledTimes(1)
    w.unmount()
  })
})
