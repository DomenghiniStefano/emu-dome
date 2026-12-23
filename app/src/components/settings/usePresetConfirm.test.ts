import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import type { Preset, PresetChange } from '@/emu'
import { createToasts, provideToasts } from '@/composables/useToasts'
import { i18n } from '@/i18n'
import { usePresetConfirm } from './usePresetConfirm'

const bridge = vi.hoisted(() => ({ plan: vi.fn(), apply: vi.fn() }))
vi.mock('@/emu', () => ({
  emu: { settings: { presetPlan: bridge.plan, presetApply: bridge.apply } },
}))
vi.mock('@/lib/settingsModel', async original => ({
  ...(await original<typeof import('@/lib/settingsModel')>()),
  loadSchema: () =>
    Promise.resolve({
      entries: ['speed.rew', 'video.vsync'].map(key => ({ key, kind: { type: 'toggle' } })),
    }),
}))

const flush = () => new Promise(r => setTimeout(r, 0))
const REWIND: PresetChange = { key: 'speed.rew', from: true, to: false }
const VSYNC: PresetChange = { key: 'video.vsync', from: false, to: true }
const REFUSED = { code: 'settingsReadFailed', params: { file: 'device.json', cause: 'other' } }

function setup() {
  const preset = ref<Preset>('performance')
  const on = { applied: vi.fn(), failed: vi.fn() }
  const toasts = createToasts()
  let confirm!: ReturnType<typeof usePresetConfirm>
  const Inner = defineComponent({
    setup() {
      confirm = usePresetConfirm(() => preset.value, on)
      return () => h('div')
    },
  })
  const wrapper = mount(
    defineComponent({
      setup() {
        provideToasts(toasts)
        return () => h(Inner)
      },
    }),
    { global: { plugins: [i18n] } },
  )
  return { preset, on, toasts, confirm, wrapper }
}

beforeEach(() => {
  vi.resetAllMocks()
  i18n.global.locale.value = 'en'
})

describe('usePresetConfirm', () => {
  it('applies nothing until asked, and not before the plan is read', async () => {
    bridge.plan.mockResolvedValue([REWIND])
    const { confirm, on } = setup()
    await confirm.apply()
    expect(bridge.apply).not.toHaveBeenCalled()
    await flush()
    expect(confirm.rows.value).toHaveLength(1)
    expect(bridge.apply).not.toHaveBeenCalled()
    await confirm.apply()
    expect(bridge.apply).toHaveBeenCalledExactlyOnceWith('performance')
    expect(on.applied).toHaveBeenCalledOnce()
  })

  it('drops the plan of a preset no longer asked for', async () => {
    let late!: (changes: PresetChange[]) => void
    bridge.plan.mockImplementation((p: Preset) =>
      p === 'performance' ? new Promise(r => (late = r)) : Promise.resolve([VSYNC]),
    )
    const { confirm, preset } = setup()
    preset.value = 'battery'
    await flush()
    late([REWIND])
    await flush()
    expect(confirm.rows.value?.map(r => r.key)).toEqual(['video.vsync'])
  })

  it('a refused apply says why and leaves the question open, ready for another press', async () => {
    bridge.plan.mockResolvedValue([REWIND])
    bridge.apply.mockRejectedValueOnce(REFUSED)
    const { confirm, on, toasts } = setup()
    await flush()
    await confirm.apply()
    expect(toasts.list.value).toHaveLength(0)
    expect(confirm.error.value).toBeTruthy()
    expect(on.applied).not.toHaveBeenCalled()
    expect(on.failed).not.toHaveBeenCalled()
    expect(confirm.busy.value).toBe(false)
    await confirm.apply()
    expect(confirm.error.value).toBeNull()
    expect(on.applied).toHaveBeenCalledOnce()
  })

  it('a plan that cannot be read closes the question and says why', async () => {
    bridge.plan.mockRejectedValue(REFUSED)
    const { on, toasts } = setup()
    await flush()
    expect(on.failed).toHaveBeenCalledOnce()
    expect(toasts.list.value).toHaveLength(1)
  })
})
