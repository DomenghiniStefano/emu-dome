// The page's deletion flow, mounted: the press asks first and Rust is called only on «Remove»;
// after the game went, the next row's action takes the focus.
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { reactive, ref } from 'vue'
import { i18n } from '@/i18n'
import { useNavHarness } from '@/design-system/components/navHarness'
import type { StorageBreakdown, StorageGame } from '@/emu'
import StoragePage from './StoragePage.vue'

const bridge = vi.hoisted(() => ({
  breakdown: vi.fn(),
  removeGame: vi.fn(),
  notify: vi.fn(),
  failWith: vi.fn(),
}))
vi.mock('@/emu', () => ({
  emu: { storage: { breakdown: bridge.breakdown, removeGame: bridge.removeGame } },
}))
vi.mock('@/composables/useToasts', () => ({
  useToasts: () => ({ notify: bridge.notify }),
  useErrorSink: () => bridge.failWith,
}))
vi.mock('@/lib/library', () => ({ library: reactive({ games: [] }), reloadLibrary: vi.fn() }))
vi.mock('@/components/cloud/cloudState', () => ({
  cloud: reactive({
    status: { signedIn: true },
    games: [
      { id: 'gba:1', onDrive: true },
      { id: 'gba:2', onDrive: true },
    ],
  }),
  ensureGames: vi.fn(() => Promise.resolve()),
}))
vi.mock('./useStorageStatus', () => ({
  coverStorageWarning: () => () => {},
  useStorageStatus: () => ({ status: ref(null) }),
}))

useNavHarness()

const game = (id: string, title: string): StorageGame =>
  ({ id, title, console: 'gba', size: 1e9, location: { kind: 'app' } }) as StorageGame
const sizes = (games: StorageGame[]): StorageBreakdown => ({
  free: null,
  total: null,
  gamesBytes: 2e9,
  quickBytes: 0,
  otherBytes: 0,
  otherAppsBytes: null,
  games,
  quickSlots: 0,
  quickGames: 0,
  screenshotBytes: 0,
  screenshotCount: 0,
  screenshotGames: [],
  tempBytes: 0,
})

describe('StoragePage', () => {
  it('asks before removing a game, then puts the focus on the next row', async () => {
    i18n.global.locale.value = 'en'
    const first = game('gba:1', 'Alpha')
    const second = game('gba:2', 'Beta')
    bridge.breakdown.mockResolvedValueOnce(sizes([first, second]))
    bridge.breakdown.mockResolvedValue(sizes([second]))
    bridge.removeGame.mockResolvedValue(1e9)
    const w = mount(StoragePage, { attachTo: document.body, global: { plugins: [i18n] } })
    await flushPromises()

    const remove = (title: string) =>
      [...document.querySelectorAll<HTMLButtonElement>('[data-storage-game] button')].find(b =>
        b.getAttribute('aria-label')?.includes(title),
      )
    remove('Alpha')!.click()
    await flushPromises()

    const dialog = document.querySelector('[role="alertdialog"], [role="dialog"]')
    expect(dialog).not.toBeNull()
    expect(bridge.removeGame).not.toHaveBeenCalled()

    const confirm = [...dialog!.querySelectorAll<HTMLButtonElement>('button')].find(
      b => b.textContent?.trim() === remove('Alpha')!.textContent?.trim(),
    )
    confirm!.click()
    await flushPromises()
    await vi.waitFor(() => expect(document.activeElement).toBe(remove('Beta')))

    expect(bridge.removeGame).toHaveBeenCalledWith('gba:1')
    w.unmount()
  })
})
