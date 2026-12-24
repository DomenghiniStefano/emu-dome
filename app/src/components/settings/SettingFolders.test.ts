import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LibraryFolder, LibraryGame } from '@/emu'
import { i18n } from '@/i18n'
import { library } from '@/lib/library'
import { track, useNavHarness } from '@/design-system/components/navHarness'
import SettingFolders from './SettingFolders.vue'

vi.mock('@/emu', () => ({ emu: {} }))
// The device as each test sets it (useDeviceLayout reads it from the schema).
const layout = vi.hoisted(() => ({ phone: false }))
vi.mock('@/composables/useDeviceLayout', async () => {
  const { computed } = await import('vue')
  return { useDeviceLayout: () => ({ touchDensity: computed(() => layout.phone) }) }
})
useNavHarness()

const folder = (path: string, access: LibraryFolder['access'] = 'reachable') => ({
  path,
  name: path,
  title: path,
  picked: false,
  access,
})
const t = i18n.global.t

beforeEach(() => {
  i18n.global.locale.value = 'en'
  layout.phone = false
  library.folders = [folder('A'), folder('B', 'unreachable'), folder('C', 'permissionLost')]
  library.games = [
    { folder: 'A' },
    { folder: 'A' },
    { folder: 'B' },
    { folder: null },
  ] as LibraryGame[]
})

function show(props: { folders?: string[]; modified?: boolean } = {}) {
  return track(
    mount(SettingFolders, {
      props: {
        settingKey: 'library.folders',
        title: 'Chosen folders',
        folders: props.folders ?? ['A', 'B', 'C'],
        modified: props.modified ?? false,
        disabled: false,
      },
      global: { plugins: [i18n] },
      attachTo: document.body,
    }),
  )
}

describe('SettingFolders (#471)', () => {
  it('sums up the folders, their games and those that cannot be read, and opens the page', async () => {
    const w = show()
    expect(w.text()).toContain(
      `${t('library.folders.count', { n: 3 }, 3)} · ${t('firstRun.games.count', { n: 3 }, 3)}`,
    )
    expect(w.text()).toContain(t('library.folders.unreachable', { n: 2 }, 2))
    const button = w.get('button')
    expect(button.text()).toBe(t('library.folders.manage'))
    await button.trigger('click')
    expect(w.emitted('manage')).toHaveLength(1)
  })

  it('every folder reachable: no warning; the phone says «Manage»', () => {
    library.folders = [folder('A'), folder('B'), folder('C')]
    layout.phone = true
    const w = show()
    expect(w.find('[data-slot="ed-field__warning"]').exists()).toBe(false)
    expect(w.get('button').text()).toBe(t('library.folders.manageShort'))
    // No icon on the phone; the computer has it.
    expect(w.find('[data-slot="ed-item__lead"]').exists()).toBe(false)
    layout.phone = false
    expect(show().find('[data-slot="ed-item__lead"]').exists()).toBe(true)
  })

  it('no folder: «No folders» alone, no count of games', () => {
    const w = show({ folders: [] })
    expect(w.get('[data-slot="ed-item__sub"]').text()).toBe(t('library.folders.count', { n: 0 }, 0))
  })

  it('changed: «Modificato» after its name, the setting rows’ mark', () => {
    expect(show().find('[data-slot="ed-setting__mark"]').exists()).toBe(false)
    const mark = show({ modified: true }).get('[data-slot="ed-setting__mark"]')
    expect(mark.text()).toBe(t('ds.setting.modified'))
  })
})
