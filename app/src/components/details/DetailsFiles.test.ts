import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { h, ref } from 'vue'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { nextMillisecond } from '@/design-system/components/navHarness'
import type { LibraryGame } from '@/emu'
import DetailsFiles from './DetailsFiles.vue'

const bridge = vi.hoisted(() => ({ setName: vi.fn(), failWith: vi.fn(), separate: vi.fn() }))
vi.mock('@/composables/useSeparateGame', () => ({ useSeparateGame: () => bridge.separate }))
vi.mock('@/emu', () => ({
  emu: { library: { setName: bridge.setName, setFlags: vi.fn() }, gameFileTitle: vi.fn() },
}))
vi.mock('@/composables/useToasts', () => ({
  useToasts: () => ({ notify: vi.fn(), failWith: bridge.failWith }),
  useErrorSink: () => bridge.failWith,
}))
vi.mock('@/composables/useStreamerMode', () => ({
  useStreamerMode: () => ({ on: ref(false), path: (p: string) => p }),
}))
vi.mock('@/composables/useDeviceLayout', () => ({
  coarsePointer: () => false,
  useDeviceLayout: () => ({ touchDensity: ref(false) }),
}))

const game = (id: string, title: string, renamed = false) =>
  ({
    id,
    title,
    romTitle: `${title} (ROM)`,
    renamed,
    console: 'gba',
    colour: '#2f5d8a',
    cover: 'generated',
    coverUrl: null,
    path: `C:/Games/${id}.gba`,
    size: 1024,
    hidden: false,
    lastPlayed: null,
    playTimeSecs: 0,
    region: null,
  }) as unknown as LibraryGame

function show(g: LibraryGame) {
  return mount(DetailsFiles, {
    props: { game: g, device: 'desktop' },
    attachTo: document.body,
    global: {
      plugins: [i18n],
      provide: { [DS_TEXTS as symbol]: dsTexts },
      stubs: { GameDriveFile: { render: () => h('div') } },
    },
  })
}
/** A call to `setName` that answers when the test says. */
function pending() {
  let answer: (fail?: unknown) => void = () => {}
  bridge.setName.mockImplementationOnce(
    () => new Promise<void>((ok, ko) => (answer = fail => (fail ? ko(fail) : ok()))),
  )
  return (fail?: unknown) => answer(fail)
}

beforeEach(() => {
  vi.clearAllMocks()
  i18n.global.locale.value = 'en'
  bridge.setName.mockResolvedValue(undefined)
})
afterEach(() => {
  document.body.innerHTML = ''
})

describe('DetailsFiles › the shown name', () => {
  it('Enter sends it; the field holds still, never disabled, and keeps the focus', async () => {
    const w = show(game('gba:a', 'Pocket Quest'))
    const input = w.get<HTMLInputElement>('input')
    input.element.focus()
    await input.setValue('My Quest')
    const answer = pending()
    await input.trigger('keydown', { key: 'Enter' })
    expect(bridge.setName).toHaveBeenCalledWith('gba:a', 'My Quest')
    expect(input.element.disabled).toBe(false)
    expect(input.element.readOnly).toBe(true)
    expect(input.attributes('aria-busy')).toBe('true')
    expect(document.activeElement).toBe(input.element)
    answer()
    await flushPromises()
    expect(input.element.readOnly).toBe(false)
    expect(document.activeElement).toBe(input.element)
    w.unmount()
  })

  it('another game shown while the name is sent: its own name, untouched by the answer', async () => {
    const w = show(game('gba:a', 'Pocket Quest'))
    const input = w.get<HTMLInputElement>('input')
    await input.setValue('My Quest')
    const answer = pending()
    await input.trigger('keydown', { key: 'Enter' })
    await w.setProps({ game: game('gba:b', 'Dual Tales') })
    expect(input.element.value).toBe('Dual Tales')
    expect(input.element.readOnly).toBe(false)
    answer({ code: 'libraryWriteFailed' })
    await flushPromises()
    expect(bridge.failWith).toHaveBeenCalledTimes(1)
    expect(input.element.value).toBe('Dual Tales')
    w.unmount()
  })

  it('a failure puts the shown name back', async () => {
    const w = show(game('gba:a', 'Pocket Quest'))
    const input = w.get<HTMLInputElement>('input')
    await input.setValue('My Quest')
    bridge.setName.mockRejectedValueOnce({ code: 'libraryWriteFailed' })
    await input.trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(bridge.failWith).toHaveBeenCalledTimes(1)
    expect(input.element.value).toBe('Pocket Quest')
    w.unmount()
  })

  it('«Restore the original name» only once renamed: it sends the ROM’s title back', async () => {
    const restore = (w: ReturnType<typeof show>) =>
      w.findAll('button').find(b => b.text() === 'Restore the original name')
    const plain = show(game('gba:a', 'Pocket Quest'))
    expect(restore(plain)).toBeUndefined()
    plain.unmount()

    const w = show(game('gba:a', 'My Quest', true))
    await restore(w)!.trigger('click')
    await flushPromises()
    expect(bridge.setName).toHaveBeenCalledWith('gba:a', '')
    expect(w.get<HTMLInputElement>('input').element.value).toBe('My Quest (ROM)')
    w.unmount()
  })
})

describe('DetailsFiles › the grouping (the hero’s «…» is gone)', () => {
  const regroup = (w: ReturnType<typeof show>) =>
    w.findAll('button').find(b => b.text() === 'Restore automatic grouping')
  it('a game the user separated offers to group it again; one alone, nothing', async () => {
    const alone = show(game('gba:a', 'Pocket Quest'))
    expect(regroup(alone)).toBeUndefined()
    alone.unmount()

    const g = { ...game('gba:a', 'Pocket Quest'), separated: true } as LibraryGame
    const w = show(g)
    nextMillisecond()
    await regroup(w)!.trigger('click')
    expect(bridge.separate).toHaveBeenCalledWith(g, false)
    w.unmount()
  })

  it('regrouped into no family: the button goes, «Choose the cover…» takes the focus', async () => {
    const g = { ...game('gba:a', 'Pocket Quest'), separated: true } as LibraryGame
    const w = show(g)
    // The library's news arrives: the game is in no family any more, so the button goes.
    bridge.separate.mockImplementation(async () => {
      await w.setProps({ game: { ...g, separated: false } })
      return true
    })
    const button = regroup(w)!
    button.element.focus()
    nextMillisecond()
    await button.trigger('click')
    await flushPromises()
    expect(regroup(w)).toBeUndefined()
    expect(document.activeElement).toBe(w.get('[data-cover-choose]').element)
    w.unmount()
  })
})
