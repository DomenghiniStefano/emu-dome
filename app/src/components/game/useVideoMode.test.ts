import { beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { nativeAvailable, videoMode } from '@/lib/videoMode'
import { useVideoMode } from './useVideoMode'

const m = vi.hoisted(() => ({
  videoMode: vi.fn(),
  setVideoMode: vi.fn(),
  set: vi.fn(),
  readSetting: vi.fn(),
  changed: null as null | (() => void),
}))
vi.mock('@/emu', () => ({
  emu: { videoMode: m.videoMode, setVideoMode: m.setVideoMode, settings: { set: m.set } },
}))
vi.mock('@/lib/settingsModel', () => ({ GLOBAL: { level: 'global' }, readSetting: m.readSetting }))
vi.mock('@/composables/useSettingsChanged', () => ({
  onSettingsChanged: (_key: string, cb: () => void) => {
    m.changed = cb
    return Promise.resolve(() => {})
  },
}))

/** A promise resolved from the test. */
function later<T>() {
  let resolve!: (v: T) => void
  const promise = new Promise<T>(r => (resolve = r))
  return { promise, resolve }
}
const flush = () => new Promise(r => setTimeout(r, 0))

async function start() {
  const toasts = { failWith: vi.fn() }
  const v = effectScope().run(() => useVideoMode(toasts as never))!
  await v.load()
  return { v, toasts }
}

beforeEach(() => {
  vi.clearAllMocks()
  m.videoMode.mockResolvedValue(['native', true])
  m.setVideoMode.mockResolvedValue(undefined)
})

describe('useVideoMode follows video.path (#472)', () => {
  it('ends on the newest of two quick changes, whatever order their reads answer in', async () => {
    await start()
    const first = later<{ value: string }>()
    const second = later<{ value: string }>()
    m.readSetting.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    m.changed!() // Compatibile
    m.changed!() // Accelerato again
    second.resolve({ value: 'accelerated' })
    first.resolve({ value: 'compatible' })
    await flush()
    await flush()
    expect(videoMode.value).toBe('native')
    expect(m.setVideoMode).not.toHaveBeenCalled()
  })

  it('a change arriving while the switch runs is applied after it', async () => {
    await start()
    const switching = later<undefined>()
    m.setVideoMode.mockReturnValueOnce(switching.promise)
    m.readSetting
      .mockResolvedValueOnce({ value: 'compatible' })
      .mockResolvedValueOnce({ value: 'accelerated' })
    m.changed!()
    await flush()
    m.changed!()
    switching.resolve(undefined)
    await flush()
    await flush()
    expect(m.setVideoMode.mock.calls).toEqual([['webview'], ['native']])
    expect(videoMode.value).toBe('native')
  })

  it('switches nothing when the value is not read, or native is missing', async () => {
    await start()
    m.readSetting.mockResolvedValueOnce(undefined)
    m.changed!()
    await flush()
    videoMode.value = 'webview'
    nativeAvailable.value = false
    m.readSetting.mockResolvedValueOnce({ value: 'accelerated' })
    m.changed!()
    await flush()
    expect(m.setVideoMode).not.toHaveBeenCalled()
  })

  it("the quick menu's card switches, then saves the choice", async () => {
    const { v } = await start()
    await v.setVideoMode('webview')
    expect(m.setVideoMode).toHaveBeenCalledWith('webview')
    expect(m.set).toHaveBeenCalledWith('video.path', { level: 'global' }, 'compatible')
  })
})
