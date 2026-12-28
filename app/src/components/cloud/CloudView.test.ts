// The Cloud's old place, mounted with its real pages: where the focus and the scroll are when a
// page is opened and left (B), and which control takes the first focus on «Cosa sincronizzare» and
// «Giochi su Google Drive». The way back is hidden where the test says so, as it is in TV and under
// the phone's bar: else it takes every first focus.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import { createToasts, provideToasts } from '@/composables/useToasts'
import type { CloudGame, CloudStatus, SettingRow, SettingsSchema } from '@/emu'
import { i18n } from '@/i18n'
import { dispatchNav, useNavScope } from '@/nav'
import { track, useNavHarness } from '@/design-system/components/navHarness'
import CloudView from './CloudView.vue'
import { cloud, forgetGames } from './cloudState'

const bridge = vi.hoisted(() => ({
  status: vi.fn(),
  games: vi.fn(),
  page: vi.fn(),
  schema: vi.fn(),
}))
vi.mock('@/emu', () => ({
  emu: {
    cloud: { status: bridge.status, games: bridge.games },
    settings: {
      schema: bridge.schema,
      page: bridge.page,
      onChanged: () => Promise.resolve(() => {}),
    },
  },
}))
vi.mock('@/composables/useUiMode', () => ({ uiMode: { tv: false } }))
vi.mock('@/lib/library', () => ({ library: { games: [] }, reloadLibrary: vi.fn() }))

useNavHarness()

const status = {
  configured: true,
  supported: true,
  signedIn: true,
  account: null,
  quota: null,
  emudomeBytes: null,
  syncing: false,
  lastSync: null,
  syncedGames: 0,
  conflicts: [],
  pending: [],
  error: null,
  folder: { id: 'f', name: 'EmuDome' },
  chooseFolder: false,
  opensLinks: false,
} as unknown as CloudStatus
const game = {
  id: 'gba:01',
  title: 'Pocket Quest',
  console: 'gba',
  size: 1,
  state: 'both',
  here: true,
  onDrive: true,
  savesOnDrive: false,
  devices: [],
} as unknown as CloudGame
const schema = {
  device: 'desktop',
  currentPhase: 3,
  pages: ['cloud'],
  groups: [],
  sections: [{ page: 'cloud', id: 'what', keys: ['cloud.ssaves'] }],
  entries: [
    {
      key: 'cloud.ssaves',
      page: 'cloud',
      kind: { type: 'toggle' },
      default: true,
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
      consoles: ['gba'],
    },
  ],
} as unknown as SettingsSchema
const rows = [{ key: 'cloud.ssaves', value: true, source: 'global' }] as unknown as SettingRow[]

beforeEach(() => {
  i18n.global.locale.value = 'en'
  bridge.status.mockResolvedValue(status)
  bridge.games.mockResolvedValue([game])
  bridge.page.mockReset().mockResolvedValue(rows)
  bridge.schema.mockResolvedValue(schema)
  forgetGames()
  cloud.status = status
})

const laidOut = () => HTMLElement.prototype.getClientRects
let restore: (() => void) | null = null
/** The way back is not laid out, as in TV. */
function hideWayBack() {
  const all = laidOut()
  HTMLElement.prototype.getClientRects = function () {
    return this.getAttribute('aria-label') === 'Back'
      ? ([] as unknown as DOMRectList)
      : all.call(this)
  }
  restore = () => (HTMLElement.prototype.getClientRects = all)
}
afterEach(() => {
  restore?.()
  restore = null
})

async function show() {
  const w = track(
    mount(
      defineComponent(() => {
        provideToasts(createToasts())
        const root = ref<HTMLElement | null>(null)
        useNavScope(root)
        return () => h('div', { ref: root }, [h(CloudView)])
      }),
      { attachTo: document.body, global: { plugins: [i18n] } },
    ),
  )
  await flushPromises()
  return w
}
/** The main page's row named `title`. */
const row = (title: string) =>
  [...document.querySelectorAll<HTMLElement>('button')].find(b => b.textContent?.includes(title))!

describe('CloudView', () => {
  it('opens a page at the top; B brings back the scroll and the focus on its row', async () => {
    const w = await show()
    const box = w.find('[data-slot="ed-page"]').element.parentElement as HTMLElement
    const devices = row('Devices')
    devices.focus()
    box.scrollTop = 300
    devices.click()
    await flushPromises()
    expect(box.scrollTop).toBe(0)
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Back')
    dispatchNav('back')
    await flushPromises()
    expect(document.activeElement).toBe(devices)
    expect(box.scrollTop).toBe(300)
  })

  it('«What to sync» gives the first focus to a setting once its rows are read', async () => {
    await show()
    let read!: () => void
    bridge.page.mockReturnValue(new Promise(r => (read = () => r(rows))))
    hideWayBack()
    row('What to sync').click()
    await flushPromises()
    read()
    await flushPromises()
    expect(document.activeElement?.getAttribute('role')).toBe('switch')
  })

  it('«Games on Google Drive» gives the first focus to a game, not to the search', async () => {
    await show()
    hideWayBack()
    row('Games on Google Drive').click()
    await flushPromises()
    expect(document.activeElement?.getAttribute('aria-label')).toContain('Pocket Quest')
  })
})
