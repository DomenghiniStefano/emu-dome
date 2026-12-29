// Impostazioni › Cloud and its status card's one message: a failure the card shows is no toast,
// but under one of its pages (the card unseen) the user's action says it.
import { flushPromises, shallowMount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import type { CloudStatus, ErrorCode } from '@/emu'
import { i18n } from '@/i18n'
import CloudSettingsPage from './CloudSettingsPage.vue'
import { applyStatus, userAction } from './cloudState'

const bridge = vi.hoisted(() => ({ report: vi.fn(), status: vi.fn() }))
vi.mock('@/emu', () => ({ emu: { cloud: { status: bridge.status } } }))
vi.mock('@/lib/errors', () => ({ reportError: bridge.report }))
vi.mock('@/composables/useToasts', () => ({
  useErrorSink: () => vi.fn(),
  useToasts: () => ({ withdraw: vi.fn() }),
}))
vi.mock('./useCloudAccount', () => ({
  useCloudAccount: () => ({ signingIn: ref(false), signingOut: ref(false) }),
}))
vi.mock('./useCloudSync', () => ({
  useCloudSync: () => ({ syncing: ref(false), choosingId: computed(() => null) }),
}))
vi.mock('./useCloudGames', () => ({ useCloudGames: () => ({}) }))
vi.mock('./useCloudSettingRows', () => ({
  useCloudSettingRows: () => ({ rows: ref({}), load: () => Promise.resolve() }),
}))

const offline: ErrorCode = { code: 'cloudOffline' }
const status = (error: ErrorCode | null) =>
  ({ signedIn: true, syncing: false, error, conflicts: [], pending: [] }) as unknown as CloudStatus

/** A user's action meeting the failure the status then holds. */
const fails = () =>
  userAction(async () => {
    applyStatus(status(offline))
    throw offline
  })

describe('CloudSettingsPage', () => {
  it('silences the failure its card shows only while it is on screen', async () => {
    bridge.status.mockResolvedValue(status(null))
    const w = shallowMount(CloudSettingsPage, { global: { plugins: [i18n] } })
    await flushPromises()
    await fails()
    expect(bridge.report).not.toHaveBeenCalled()

    applyStatus(status(null))
    await w.setProps({ shown: false })
    await fails()
    expect(bridge.report).toHaveBeenCalledExactlyOnceWith(offline)

    bridge.report.mockClear()
    applyStatus(status(null))
    await w.setProps({ shown: true })
    await fails()
    expect(bridge.report).not.toHaveBeenCalled()
    w.unmount()
  })
})
