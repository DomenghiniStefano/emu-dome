import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { nextMillisecond } from '@/design-system/components/navHarness'
import type { LibraryGame, SettingKey } from '@/emu'
import DetailsSettings from './DetailsSettings.vue'
import type { OverrideRow } from './gameOverrides'

// The panel calls nothing itself: its parent writes the settings.
vi.mock('@/emu', () => ({ emu: {} }))
const { touch, jump } = await vi.hoisted(async () => {
  const { ref } = await import('vue')
  return { touch: ref(false), jump: vi.fn() }
})
vi.mock('@/composables/useDeviceLayout', () => ({
  coarsePointer: () => false,
  useDeviceLayout: () => ({ touchDensity: touch }),
}))
vi.mock('@/components/shell/useShellJump', () => ({ useShellJump: () => jump }))

const row = (key: string, name: string): OverrideRow => ({
  key: key as SettingKey,
  name,
  value: 'On',
  level: 'Game Boy Advance',
  origin: 'For every Game Boy Advance game: Off',
  page: 'Video',
})
const rows = [row('video.filter', 'Filter'), row('audio.lat', 'Latency'), row('speed.ff', 'Fast')]
const game = { id: 'gba:abc', title: 'Pocket Quest', console: 'gba' } as unknown as LibraryGame

function show(list: OverrideRow[]) {
  return mount(DetailsSettings, {
    props: { game, rows: list },
    attachTo: document.body,
    global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
  })
}
const buttonNamed = (text: string) =>
  [...document.querySelectorAll<HTMLElement>('button')].find(b => b.textContent?.includes(text))!
type Shown = ReturnType<typeof show>

const resetOf = (name: string) =>
  document.querySelector<HTMLElement>(`[data-setting] button[aria-label*="${name}"]`)!
/** Presses a row's reset with the focus on it; the parent then sends the rows without it. */
async function resetRow(w: Shown, name: string) {
  const button = resetOf(name)
  button.focus()
  button.click()
  await flushPromises()
  const key = w.emitted<[SettingKey]>('reset')!.at(-1)![0]
  await w.setProps({ rows: w.props('rows').filter(r => r.key !== key) })
  await flushPromises()
}

beforeEach(() => {
  i18n.global.locale.value = 'en'
  touch.value = false
  jump.mockReset()
})
afterEach(() => {
  document.body.innerHTML = ''
})

describe('DetailsSettings', () => {
  it('a row opens its own page at the game’s level; the link opens them all', async () => {
    const w = show(rows)
    await flushPromises()
    nextMillisecond()
    document
      .querySelector<HTMLElement>('[data-setting="audio.lat"] [data-slot="ed-setting__go"]')!
      .click()
    document.querySelector<HTMLElement>('[data-slot="ed-link"]')!.click()
    await flushPromises()
    expect(w.emitted('open')).toEqual([['audio.lat'], []])
    w.unmount()
  })

  it('«Controls»: remap on every device, touch controls only on the phone, no turbo', async () => {
    const w = show([])
    await flushPromises()
    nextMillisecond()
    buttonNamed('Remap').click()
    expect(w.emitted('remap')).toHaveLength(1)
    expect(document.body.textContent).not.toContain('Touch controls')
    expect(document.body.textContent).not.toContain('turbo')
    touch.value = true
    await flushPromises()
    // Vue drops a click in the millisecond its handler was attached.
    nextMillisecond()
    buttonNamed('Touch controls').click()
    expect(jump).toHaveBeenCalledWith('touchEditor')
    w.unmount()
  })

  it('a row reset: the focus goes to the next row’s reset, the previous one’s at the end', async () => {
    const w = show(rows)
    await flushPromises()
    await resetRow(w, 'Latency')
    expect(document.activeElement).toBe(resetOf('Fast'))
    await resetRow(w, 'Fast')
    expect(document.activeElement).toBe(resetOf('Filter'))
    w.unmount()
  })

  it('shows the DS pointer row in «Controls» whenever it is given, with no override', async () => {
    const w = mount(DetailsSettings, {
      props: { game, rows: [], pointer: { name: 'Touch the lower screen', value: 'Mouse' } },
      attachTo: document.body,
      global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
    })
    await flushPromises()
    expect(document.body.textContent).toContain('Touch the lower screen')
    expect(document.body.textContent).toContain('Mouse')
    await w.setProps({ pointer: null })
    expect(document.body.textContent).not.toContain('Touch the lower screen')
    w.unmount()
  })

  it('the last row reset: the focus goes to «Open all the settings»', async () => {
    const w = show([rows[0]!])
    await flushPromises()
    await resetRow(w, 'Filter')
    expect(document.activeElement?.getAttribute('data-slot')).toBe('ed-link')
    w.unmount()
  })

  it('a focus moved elsewhere meanwhile stays there', async () => {
    const w = show(rows)
    await flushPromises()
    resetOf('Latency').click()
    await flushPromises()
    resetOf('Filter').focus()
    await w.setProps({ rows: [rows[0]!, rows[2]!] })
    await flushPromises()
    expect(document.activeElement).toBe(resetOf('Filter'))
    w.unmount()
  })

  it('«Reset all» is sent once confirmed and its Dialog gone, never on cancel', async () => {
    const w = show(rows)
    await flushPromises()
    const open = () =>
      [...document.querySelectorAll<HTMLElement>('button')].find(
        b => b.textContent === 'Reset all',
      )!
    const inDialog = (text: string) =>
      [...document.querySelectorAll<HTMLElement>('[role="alertdialog"] button')].find(
        b => b.textContent?.trim() === text,
      )!
    open().click()
    await flushPromises()
    inDialog('Cancel').click()
    await flushPromises()
    expect(w.emitted('resetAll')).toBeUndefined()

    open().click()
    await flushPromises()
    inDialog('Reset all').click()
    await flushPromises()
    expect(document.querySelector('[role="alertdialog"]')).toBeNull()
    expect(w.emitted('resetAll')).toHaveLength(1)
    w.unmount()
  })
})
