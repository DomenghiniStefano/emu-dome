import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, reactive } from 'vue'
import type { SettingEntry, SettingKey, SettingRow, SettingsSchema } from '@/emu'
import { i18n } from '@/i18n'
import { refreshBiosStatus } from '@/lib/biosStatus'
import { cloud } from '@/components/cloud/cloudState'
import { setErrorSink } from '@/lib/errors'
import { RUNTIME_OPTIONS_POLL_MS, useSettingRow, type SettingRowInput } from './useSettingRow'

const bridge = vi.hoisted(() => ({
  appVersion: vi.fn(),
  biosStatus: vi.fn(),
  backgroundName: vi.fn<(name: string) => Promise<string | null>>(async () => null),
  runtimeOptions: vi.fn<(key: string) => Promise<string[]>>(async () => []),
  graphicsApi: vi.fn<() => Promise<string | null>>(async () => null),
}))
vi.mock('@/emu', () => ({
  backgroundThumbUrl: (name: string) => `thumb:${name}`,
  emu: {
    appVersion: bridge.appVersion,
    graphicsApi: bridge.graphicsApi,
    bios: { status: bridge.biosStatus },
    settings: { backgroundName: bridge.backgroundName, runtimeOptions: bridge.runtimeOptions },
  },
}))

const t = (key: string, params: Record<string, unknown> = {}) => i18n.global.t(key, params)
const flush = () => new Promise(r => setTimeout(r, 0))

const entry = (key: SettingKey, over: Partial<SettingEntry> = {}): SettingEntry => ({
  key,
  page: key.split('.')[0] ?? '',
  kind: { type: 'toggle' },
  default: false,
  levels: ['default', 'global', 'console', 'game', 'session'],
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
  ...over,
})
const schema: SettingsSchema = {
  device: 'desktop',
  currentPhase: 1,
  pages: [],
  groups: [],
  sections: [],
  entries: [],
}
const fileEntry = (key: SettingKey) => entry(key, { kind: { type: 'file' }, default: '' })
const globalOnly = (key: SettingKey) => entry(key, { levels: ['default', 'global'] })

function setup(e: SettingEntry, over: Partial<SettingRowInput> = {}) {
  const props = reactive<SettingRowInput>({
    entry: e,
    row: undefined,
    schema,
    level: 'global',
    scoped: false,
    ...over,
  })
  let row!: ReturnType<typeof useSettingRow>
  const wrapper = mount(
    defineComponent({
      setup() {
        row = useSettingRow(props)
        return () => h('div')
      },
    }),
    { global: { plugins: [i18n] } },
  )
  return { row, props, wrapper }
}

beforeEach(async () => {
  vi.clearAllMocks()
  i18n.global.locale.value = 'en'
  bridge.appVersion.mockResolvedValue('0.4.2')
  bridge.biosStatus.mockResolvedValue([])
  await refreshBiosStatus()
})

describe('useSettingRow', () => {
  it('shows the count Rust gives a row in its plural form', () => {
    const link = { type: 'action', style: 'link' } as const
    const many = setup(entry('cores.mgbaall', { kind: link, default: null, count: 17 })).row
    expect(many.desc.value).toMatch(/^17 advanced mGBA options\./)
    const one = setup(entry('cores.mdsall', { kind: link, default: null, count: 1 })).row
    expect(one.desc.value).toMatch(/^1 advanced melonDS DS option\./)
  })

  it('describes a row whose count is unknown without a number (#266)', () => {
    const link = { type: 'action', style: 'link' } as const
    const { row } = setup(entry('cores.azall', { kind: link, default: null }))
    expect(row.desc.value).toBe(t('settings.cores.azall.desc'))
    expect(row.desc.value).not.toMatch(/option\./)
  })

  it('names the row and describes it from its messages', () => {
    const { row } = setup(entry('general.theme'))
    expect(row.name.value).toBe(t('settings.general.theme.name'))
    expect(row.desc.value).toBe(t('settings.general.theme.desc'))
    expect(row.buttonText.value).toBe('')
  })

  it('says why a row is locked at this level apart from its own words', () => {
    const { row, props } = setup(globalOnly('general.theme'), { level: 'console' })
    const own = t('settings.general.theme.desc')
    expect(row.desc.value).toBe(own)
    expect(row.locked.value).toBe(t('settingsUi.lockedGlobal'))
    expect(row.state.value.disabled).toBe(true)
    props.level = 'global'
    expect(row.locked.value).toBeUndefined()

    const phoneOnly = entry('general.theme', { platform: 'phone' })
    expect(setup(phoneOnly).row.locked.value).toBe(t('settingsUi.lockedPhone'))
  })

  it('says «Prossimamente» for a row with no backend yet, not for a locked one', () => {
    const { row } = setup(fileEntry('online.wfc'))
    expect(row.desc.value).toBe(t('settings.online.wfc.desc'))
    expect(row.soon.value).toBe(true)
    const locked = setup(
      entry('online.wfc', { kind: { type: 'file' }, default: '', levels: ['default', 'global'] }),
      { level: 'console' },
    ).row
    expect(locked.soon.value).toBe(false)
  })

  it('gives rows with live data their neutral words: built-in BIOS, signed out, not yet', () => {
    expect(setup(fileEntry('bios.bgba')).row.desc.value).toContain(
      t('settings.bios.bgba.status.builtin'),
    )
    expect(setup(entry('cloud.acct')).row.desc.value).toBe(t('settings.cloud.acct.value.signedOut'))
    expect(setup(entry('cloud.space')).row.desc.value).toBe(
      t('settings.cloud.acct.value.signedOut'),
    )
  })

  it('shows the Google account and its space as the sync has them (#31)', () => {
    const status = {
      configured: true,
      supported: true,
      signedIn: true,
      account: { name: 'Ada', email: null },
      quota: { limit: 15 * 1024 ** 3, usage: 6 * 1024 ** 3 },
      emudomeBytes: 1024 ** 3,
      syncing: false,
      lastSync: 1,
      syncedGames: 0,
      conflicts: [],
      pending: [],
      error: null,
      folder: null,
      chooseFolder: false,
      opensLinks: true,
    }
    cloud.status = status
    const acct = setup(entry('cloud.acct')).row
    expect(acct.desc.value).toBe(t('settings.cloud.acct.desc'))
    // Whose account it is stays in the Cloud section (streamer mode has nothing to hide here).
    expect(acct.desc.value).not.toContain('Ada')
    expect(acct.buttonText.value).toBe(t('settings.cloud.acct.value.open'))
    expect(setup(entry('cloud.space')).row.desc.value).toBe(
      // The space before the unit does not break (lib/formats.ts).
      t('settings.cloud.space.desc', {
        free: '9 GB',
        total: '15 GB',
      }),
    )
    expect(setup(entry('cloud.sgames')).row.desc.value).toBe('')
    cloud.status = { ...status, signedIn: false, configured: false }
    expect(setup(entry('cloud.acct')).row.desc.value).toBe(t('errors.cloudNotConfigured'))
    cloud.status = null
  })

  it('shows the app’s version once the bridge answers; other rows never ask', async () => {
    const { row } = setup(entry('about.ver'))
    await flush()
    expect(bridge.appVersion).toHaveBeenCalledOnce()
    expect(row.desc.value).toBe(t('settings.about.ver.desc', { version: '0.4.2' }))
    setup(entry('about.lic'))
    await flush()
    expect(bridge.appVersion).toHaveBeenCalledOnce()
  })

  it('a file row says no file is chosen, then shows the chosen file’s name when it has a picker', () => {
    const { row, props } = setup(fileEntry('fx.fxfile'))
    expect(row.noFile.value).toBe(t('settings.fx.fxfile.value.none'))
    expect(row.fileName.value).toBe('')
    props.row = { key: 'fx.fxfile', value: 'C:\\fx\\crt.slangp', source: 'global', changed: true }
    expect(row.noFile.value).toBe('')
    expect(row.fileName.value).toBe('crt.slangp')
  })

  it('a file row without its own picker never shows a file name', () => {
    const row: SettingRow = {
      key: 'video.surroundImg',
      value: 'C:/bg.png',
      source: 'global',
      changed: true,
    }
    expect(setup(fileEntry('video.surroundImg'), { row }).row.fileName.value).toBe('')
  })

  it('a background image chosen says so, never the stored copy’s hash name', () => {
    const row: SettingRow = {
      key: 'video.surroundImg',
      value: '3f9a0c1d.png',
      source: 'global',
      changed: true,
    }
    const chosen = setup(fileEntry('video.surroundImg'), { row }).row
    expect(chosen.fileState.value).toBe(t('settings.video.surroundImg.value.chosen'))
    expect(setup(fileEntry('video.surroundImg')).row.fileState.value).toBe(
      t('settings.video.surroundImg.value.none'),
    )
  })

  it('a chosen background image shows the name it was picked under, and the button says another', async () => {
    bridge.backgroundName.mockResolvedValueOnce('sfondo.png')
    const row: SettingRow = {
      key: 'video.surroundImg',
      value: '3f9a0c1d.png',
      source: 'global',
      changed: true,
    }
    const chosen = setup(fileEntry('video.surroundImg'), { row }).row
    await flush()
    expect(bridge.backgroundName).toHaveBeenCalledWith('3f9a0c1d.png')
    expect(chosen.fileState.value).toBe('sfondo.png')
    expect(chosen.buttonText.value).toBe(t('settings.video.surroundImg.buttonOther'))
  })

  it('a chosen image with no name kept says it is chosen; none chosen keeps the first button', async () => {
    bridge.backgroundName.mockResolvedValueOnce(null)
    const row: SettingRow = {
      key: 'video.surroundImg',
      value: 'old0name.png',
      source: 'global',
      changed: true,
    }
    const kept = setup(fileEntry('video.surroundImg'), { row }).row
    await flush()
    expect(kept.fileState.value).toBe(t('settings.video.surroundImg.value.chosen'))
    const none = setup(fileEntry('video.surroundImg')).row
    expect(none.buttonText.value).toBe(t('settings.video.surroundImg.button'))
  })

  it('the «Immagine tua» tile shows the thumbnail of the page’s chosen image, or the stripes', () => {
    const imageRow: SettingRow = {
      key: 'video.surroundImg',
      value: '3f9a0c1d.png',
      source: 'global',
      changed: true,
    }
    const tile = setup(entry('video.surround'), { imageRow }).row
    expect(tile.thumb.value).toBe('thumb:3f9a0c1d.png')
    expect(setup(entry('video.surround')).row.thumb.value).toBeNull()
    expect(setup(entry('video.surroundSet')).row.thumb.value).toBeNull()
  })

  it('a file with its own name shows the name first', () => {
    const row: SettingRow = {
      key: 'fx.fxfile',
      value: 'C:\\fx\\crt.slangp',
      source: 'global',
      changed: true,
    }
    expect(setup(fileEntry('fx.fxfile'), { row }).row.fileState.value).toBe('crt.slangp')
  })

  it('words the button: sign in, use your BIOS file, the row’s own, or none', () => {
    expect(setup(entry('cloud.acct')).row.buttonText.value).toBe(
      t('settings.cloud.acct.value.signIn'),
    )
    expect(setup(fileEntry('bios.bgba')).row.buttonText.value).toBe(
      t('settings.bios.bgba.buttons.use'),
    )
    expect(setup(entry('saves.import')).row.buttonText.value).toBe(
      t('settings.saves.import.button'),
    )
  })

  it('a BIOS row follows the backend’s status: verified, not recognised, back to built-in', async () => {
    bridge.biosStatus.mockResolvedValue([{ key: 'bios.bgba', status: 'verified' }])
    const { row, props } = setup(fileEntry('bios.bgba'))
    await flush()
    expect(bridge.biosStatus).toHaveBeenCalled()
    expect(row.desc.value).toContain(t('settings.bios.bgba.status.verified'))
    expect(row.buttonText.value).toBe(t('settings.bios.bgba.buttons.replace'))

    // The row's value changes (another file): the status is read again.
    bridge.biosStatus.mockResolvedValue([{ key: 'bios.bgba', status: 'unrecognised' }])
    props.row = { key: 'bios.bgba', value: 'C:/mine.bin', source: 'global', changed: true }
    await flush()
    expect(row.desc.value).toContain(t('settings.bios.bgba.status.unrecognised'))
    expect(row.buttonText.value).toBe(t('settings.bios.bgba.buttons.replace'))

    // Reset: no file, the built-in replacement again.
    bridge.biosStatus.mockResolvedValue([{ key: 'bios.bgba', status: 'builtin' }])
    props.row = { key: 'bios.bgba', value: '', source: 'default', changed: false }
    await flush()
    expect(row.desc.value).toContain(t('settings.bios.bgba.status.builtin'))
    expect(row.buttonText.value).toBe(t('settings.bios.bgba.buttons.use'))
  })

  it('lists the options this device offers, with their words and the ones not ready yet', () => {
    const surround = entry('video.surround', {
      kind: {
        type: 'choice',
        style: 'cards',
        options: ['black', 'cover', 'blur', 'builtin'],
        moreAtRuntime: false,
      },
      default: 'black',
      hiddenOptions: ['cover'],
    })
    const { row } = setup(surround)
    // An option with no words of its own has an empty description (Screens r11: only «Sfondo
    // pronto» has one).
    expect(row.options.value).toEqual([
      {
        id: 'black',
        text: t('settings.video.surround.option.black'),
        desc: '',
        notYet: false,
      },
      {
        id: 'blur',
        text: t('settings.video.surround.option.blur'),
        desc: '',
        notYet: true,
      },
      {
        id: 'builtin',
        text: t('settings.video.surround.option.builtin'),
        desc: t('settings.video.surround.optionDesc.builtin'),
        notYet: false,
      },
    ])
  })

  it('shows an option the console cannot use disabled, with its reason in the row', () => {
    const pointer = entry('pad.pointer', {
      kind: {
        type: 'choice',
        style: 'list',
        options: ['mouse', 'right_stick'],
        moreAtRuntime: false,
      },
      default: 'mouse',
      unavailableOptions: [{ option: 'right_stick', consoles: ['3ds'] }],
    })
    const why = t('settings.pad.pointer.optionWhy.right_stick')
    const ds = setup(pointer, { console: 'nds' }).row
    expect(ds.options.value.map(o => o.why)).toEqual([undefined, undefined])
    expect(ds.desc.value).toBe(t('settings.pad.pointer.desc'))
    const n3ds = setup(pointer, { console: '3ds' }).row
    expect(n3ds.options.value.map(o => o.why)).toEqual([undefined, why])
    expect(n3ds.desc.value).toBe(`${t('settings.pad.pointer.desc')} ${why}`)
  })

  it('an option without a description of its own gets none', () => {
    const theme = entry('general.theme', {
      kind: { type: 'choice', style: 'segments', options: ['dark'], moreAtRuntime: false },
    })
    expect(setup(theme).row.options.value[0]?.desc).toBe('')
  })

  it('names the API the GPU runs on in «Automatic», when it is known', async () => {
    const api = entry('video.api', {
      kind: {
        type: 'choice',
        style: 'list',
        options: ['auto', 'vulkan', 'd3d12', 'opengl'],
        moreAtRuntime: false,
      },
      default: 'auto',
    })
    const auto = (row: ReturnType<typeof setup>['row']) =>
      row.options.value.find(o => o.id === 'auto')?.text
    bridge.graphicsApi.mockResolvedValueOnce(null)
    const before = setup(api).row
    await flush()
    expect(auto(before)).toBe('Automatic')
    bridge.graphicsApi.mockResolvedValueOnce('vulkan')
    const row = setup(api).row
    await flush()
    expect(auto(row)).toBe('Automatic (Vulkan)')
    expect(row.options.value.find(o => o.id === 'vulkan')?.text).toBe('Vulkan')
  })

  it('asks for the devices again while the row is shown, and stops when it goes', async () => {
    vi.useFakeTimers()
    try {
      const out = entry('audio.out', {
        kind: { type: 'choice', style: 'list', options: ['system'], moreAtRuntime: true },
        default: 'system',
      })
      bridge.runtimeOptions.mockResolvedValue(['Speakers'])
      const { row, wrapper } = setup(out)
      await vi.advanceTimersByTimeAsync(0)
      expect(row.options.value.map(o => o.id)).toEqual(['system', 'Speakers'])
      // Headphones plugged in.
      bridge.runtimeOptions.mockResolvedValue(['Speakers', 'Headphones'])
      await vi.advanceTimersByTimeAsync(RUNTIME_OPTIONS_POLL_MS)
      expect(row.options.value.map(o => o.id)).toEqual(['system', 'Speakers', 'Headphones'])
      wrapper.unmount()
      const asked = bridge.runtimeOptions.mock.calls.length
      await vi.advanceTimersByTimeAsync(RUNTIME_OPTIONS_POLL_MS * 3)
      expect(bridge.runtimeOptions.mock.calls.length).toBe(asked)
    } finally {
      vi.useRealTimers()
    }
  })

  it('shows a failing poll once, not at every poll', async () => {
    vi.useFakeTimers()
    const shown = vi.fn()
    setErrorSink(shown)
    const quiet = [
      vi.spyOn(console, 'error').mockImplementation(() => {}),
      vi.spyOn(console, 'warn').mockImplementation(() => {}),
    ]
    try {
      const out = entry('audio.out', {
        kind: { type: 'choice', style: 'list', options: ['system'], moreAtRuntime: true },
        default: 'system',
      })
      bridge.runtimeOptions.mockRejectedValue(new Error('no devices'))
      const { wrapper } = setup(out)
      await vi.advanceTimersByTimeAsync(RUNTIME_OPTIONS_POLL_MS * 3)
      expect(bridge.runtimeOptions.mock.calls.length).toBeGreaterThan(1)
      expect(shown).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    } finally {
      setErrorSink(null)
      quiet.forEach(s => s.mockRestore())
      vi.useRealTimers()
    }
  })
})
