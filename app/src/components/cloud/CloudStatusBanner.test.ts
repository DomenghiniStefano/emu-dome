// The Cloud's status card and account line, mounted: the status title is a live region a screen
// reader hears change; access expired offers only the new sign-in; «Sincronizza ora» stays on
// screen while a transfer can be stopped, unavailable; the account line names the account, never
// in streamer mode.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { i18n } from '@/i18n'
import type { CloudProgress, CloudStatus, GameId } from '@/emu'
import { useNavHarness } from '@/design-system/components/navHarness'
import { streamerMode } from '@/lib/streamerMode'
import CloudAccount from './CloudAccount.vue'
import CloudStatusBanner from './CloudStatusBanner.vue'

vi.mock('@/emu', () => ({ emu: {} }))
const ui = vi.hoisted(() => ({ tv: false }))
vi.mock('@/composables/useUiMode', () => ({ uiMode: ui }))

useNavHarness()

const status = (more: Partial<CloudStatus> = {}): CloudStatus =>
  ({
    configured: true,
    supported: true,
    signedIn: true,
    account: { name: 'Ada Lovelace', email: 'ada@example.com' },
    quota: null,
    emudomeBytes: null,
    syncing: false,
    lastSync: 1_700_000_000_000,
    syncedGames: 3,
    conflicts: [],
    pending: [],
    error: null,
    folder: null,
    chooseFolder: false,
    opensLinks: true,
    ...more,
  }) as CloudStatus

const banner = (s: CloudStatus, progress: CloudProgress | null = null) =>
  mount(CloudStatusBanner, {
    props: {
      status: s,
      progress,
      titleOf: (id: GameId) => `T-${id}`,
      syncingNow: false,
      choosing: null,
      signingIn: false,
    },
    global: { plugins: [i18n] },
  })
const syncNow = (w: ReturnType<typeof banner>) =>
  w.findAll('button').find(b => b.text() === 'Sync now')

afterEach(() => {
  streamerMode.value = false
  ui.tv = false
})

describe('CloudStatusBanner', () => {
  it('holds the status title in a live region', () => {
    const w = banner(status())
    const live = w.find('[role="status"]')
    expect(live.exists()).toBe(true)
    // Synced: the title says when, with no line of its own.
    expect(live.text()).toMatch(/^Synced /)
    expect(w.text()).not.toContain('Last sync')
    w.unmount()
  })

  it('puts «Sign out» straight in the foot, last, so the foot pulls it to the edge (a10-003)', () => {
    const w = banner(status())
    const foot = w.find('[data-slot="ed-banner__foot"]').element
    expect(foot.lastElementChild?.textContent).toBe('Sign out')
    w.unmount()
  })

  it('offers only the new sign-in while access expired', () => {
    const w = banner(status({ error: { code: 'cloudAccessExpired' } as CloudStatus['error'] }))
    expect(syncNow(w)).toBeUndefined()
    const labels = w.findAll('button').map(b => b.text())
    expect(labels).toContain('Sign in with Google again')
    w.unmount()
  })

  it('keeps «Sync now» unavailable while a transfer that can be stopped runs', () => {
    const progress = {
      phase: 'syncing',
      game: null,
      title: null,
      done: 0,
      total: 0,
      cancellable: true,
      step: null,
      steps: null,
    } as unknown as CloudProgress
    const w = banner(status(), progress)
    expect(syncNow(w)?.attributes('aria-disabled')).toBe('true')
    w.unmount()
  })
})

describe('CloudAccount', () => {
  const account = { name: 'Ada Lovelace', email: 'ada@example.com' }
  const line = () =>
    mount(CloudAccount, {
      props: { account, signingOut: false },
      global: { plugins: [i18n] },
    })

  it('names the account: name and email', () => {
    const w = line()
    expect(w.text()).toContain('Ada Lovelace · ada@example.com')
    w.unmount()
  })

  it('shows neither in streamer mode', () => {
    streamerMode.value = true
    const w = line()
    expect(w.text()).not.toContain('Ada')
    expect(w.text()).not.toContain('ada@example.com')
    w.unmount()
  })

  it('keeps the frame words only in TV, with the sign-out', () => {
    ui.tv = true
    const w = line()
    expect(w.text()).toContain('Google account connected')
    expect(w.text()).not.toContain('Ada')
    expect(w.text()).not.toContain('ada@example.com')
    expect(w.findAll('button').some(b => b.text() === 'Sign out')).toBe(true)
    w.unmount()
  })
})
