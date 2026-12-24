import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LibraryFolder, LibraryGame } from '@/emu'
import { i18n } from '@/i18n'
import { library } from '@/lib/library'
import { track, useNavHarness } from '@/design-system/components/navHarness'
import SettingFolders from './SettingFolders.vue'

vi.mock('@/emu', () => ({ emu: {} }))
useNavHarness()

const folder = (path: string, access: LibraryFolder['access'] = 'reachable') => ({
  path,
  name: path,
  access,
})

beforeEach(() => {
  i18n.global.locale.value = 'en'
  library.folders = [folder('A'), folder('B', 'unreachable'), folder('C', 'permissionLost')]
  library.games = [
    { folder: 'A' },
    { folder: 'A' },
    { folder: 'B' },
    { folder: null },
  ] as LibraryGame[]
})

function show(phone = false) {
  return track(
    mount(SettingFolders, {
      props: {
        settingKey: 'library.folders',
        title: 'Chosen folders',
        folders: ['A', 'B', 'C'],
        phone,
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
    const t = i18n.global.t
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
    const w = show(true)
    expect(w.find('[data-slot="ed-field__warning"]').exists()).toBe(false)
    expect(w.get('button').text()).toBe(i18n.global.t('library.folders.manageShort'))
  })
})
