// E02: the empty library with a game on Google Drive (a02-012), its «Scarica» and «Scegli una
// cartella…».
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import { i18n } from '@/i18n'
import { track, useNavHarness } from '@/design-system/components/navHarness'
import type { CloudGame } from '@/emu'
import LibraryDriveEmpty from './LibraryDriveEmpty.vue'

vi.mock('@/emu', () => ({ emu: {}, AUTO_SLOT: 0, isAutoSlot: (s: number) => s === 0 }))

useNavHarness()

const game: CloudGame = {
  id: '3ds:01' as CloudGame['id'],
  title: 'Coral Orbit',
  console: '3ds',
  size: 1_800_000_000,
  state: 'driveOnly',
  here: false,
  onDrive: true,
  savesOnDrive: false,
  devices: [],
}

describe('LibraryDriveEmpty', () => {
  it('lists the game with its download and offers a folder', async () => {
    i18n.global.locale.value = 'en'
    const onDownload = vi.fn()
    const onChoose = vi.fn()
    const w = track(
      mount(
        {
          render: () =>
            h(LibraryDriveEmpty, {
              games: [game],
              download: () => ({ name: 'Download: Coral Orbit', words: 'Download' }),
              share: () => undefined,
              error: null,
              phone: true,
              onDownload,
              onChooseFolder: onChoose,
            }),
        },
        { global: { plugins: [i18n] }, attachTo: document.body },
      ),
    )
    await nextTick()
    expect(w.text()).toContain('No games on this phone')
    const buttons = [...document.querySelectorAll<HTMLElement>('button')]
    buttons.find(b => b.getAttribute('aria-label') === 'Download: Coral Orbit')!.click()
    buttons.find(b => b.textContent?.includes(i18n.global.t('library.chooseFolder')))!.click()
    expect(onDownload).toHaveBeenCalledWith(game)
    expect(onChoose).toHaveBeenCalledOnce()
  })
})
