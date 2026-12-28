// The licences page and «Novità», mounted: the texts whole, the focus at every move (a row pressed,
// the files still being read, the way back), an answer that is no longer wanted, and the failures.
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Licence } from '@/emu'
import { track, useNavHarness } from '@/design-system/components/navHarness'
import { i18n } from '@/i18n'
import { dispatchNav } from '@/nav'
import LicencesPage from './LicencesPage.vue'
import NewsPage from './NewsPage.vue'

const bridge = vi.hoisted(() => ({
  licences: vi.fn(),
  licenceText: vi.fn(),
  news: vi.fn(),
  failWith: vi.fn(),
}))
vi.mock('@/emu', () => ({
  emu: {
    about: { licences: bridge.licences, licenceText: bridge.licenceText, news: bridge.news },
    appVersion: () => Promise.resolve('0.0.2'),
  },
}))
vi.mock('@/composables/useToasts', () => ({ useErrorSink: () => bridge.failWith }))

useNavHarness()

const row = (id: string, name: string, files: string[]): Licence => ({
  id,
  kind: 'core',
  name,
  consoles: 'GBA',
  spdx: 'MPL-2.0',
  version: '1.0',
  source: `https://example.org/${id}`,
  files,
})
const t = i18n.global.t
const show = (page: typeof LicencesPage | typeof NewsPage) =>
  track(mount(page, { attachTo: document.body, global: { plugins: [i18n] } }))
const focused = () => document.activeElement?.textContent?.trim()
/** A click a few ms after the row was drawn: ListItem has a capture and a bubble listener, and Vue
 * drops the second for an event stamped no later than the listener was attached. */
async function press(words: string) {
  await new Promise(ok => setTimeout(ok, 2))
  ;[...document.querySelectorAll('button')].find(b => b.textContent?.includes(words))?.click()
}

beforeEach(() => {
  vi.resetAllMocks()
  i18n.global.locale.value = 'en'
  bridge.licences.mockResolvedValue([
    row('a', 'Alpha', ['L.txt', 'N.txt']),
    row('b', 'Beta', ['L.txt']),
  ])
})

describe('LicencesPage', () => {
  it('shows the legal texts and each file whole, and B goes back to the row it came from', async () => {
    bridge.licenceText.mockImplementation((id: string, file: string) =>
      Promise.resolve(`${id} ${file}\n\nThe end of ${file}`),
    )
    const w = show(LicencesPage)
    await flushPromises()
    for (const key of ['intro', 'games', 'trademarks'] as const)
      expect(w.text()).toContain(t(`about.licences.${key}`))
    await press('Beta')
    await flushPromises()
    expect(w.text()).toContain('https://example.org/b')
    expect(w.text()).toContain('The end of L.txt')
    dispatchNav('back')
    await flushPromises()
    expect(focused()).toContain('Beta')
    await press('Alpha')
    await flushPromises()
    expect(w.text()).toContain('a L.txt')
    expect(w.text()).toContain('The end of N.txt')
    dispatchNav('back')
    await flushPromises()
    expect(w.emitted('close')).toBeUndefined()
    dispatchNav('back')
    expect(w.emitted('close')).toHaveLength(1)
  })

  it('opens on the first licence row; up reaches the texts above it', async () => {
    show(LicencesPage)
    await flushPromises()
    expect(focused()).toContain('Alpha')
    dispatchNav('up')
    expect(focused()).toBe(t('about.licences.trademarks'))
  })

  it('rows read late take the focus only if it has not moved since the page opened', async () => {
    let answer: (rows: Licence[]) => void = () => {}
    bridge.licences.mockImplementation(() => new Promise<Licence[]>(ok => (answer = ok)))
    show(LicencesPage)
    await flushPromises()
    const intro = [...document.querySelectorAll<HTMLElement>('[tabindex="0"]')].find(
      el => el.textContent?.trim() === t('about.licences.intro'),
    )!
    intro.focus()
    answer([row('a', 'Alpha', ['L.txt'])])
    await flushPromises()
    expect(document.activeElement).toBe(intro)
  })

  it('takes the focus at once and says it is reading; a text closed meanwhile is dropped', async () => {
    let answer: (text: string) => void = () => {}
    bridge.licenceText.mockImplementation(() => new Promise<string>(ok => (answer = ok)))
    const w = show(LicencesPage)
    await flushPromises()
    await press('Beta')
    await flushPromises()
    expect(w.text()).toContain(t('about.reading'))
    // The focus on the page's round way back, named «Indietro».
    expect(document.activeElement?.getAttribute('data-slot')).toBe('ed-appbar__back')
    dispatchNav('back')
    await flushPromises()
    answer('late text')
    await flushPromises()
    expect(w.text()).not.toContain('late text')
    expect(focused()).toContain('Beta')
  })

  it('a text that cannot be read reaches the user and stops the reading', async () => {
    bridge.licenceText.mockRejectedValue('unreadable')
    const w = show(LicencesPage)
    await flushPromises()
    await press('Beta')
    await flushPromises()
    expect(bridge.failWith).toHaveBeenCalledExactlyOnceWith('unreadable')
    expect(w.text()).not.toContain(t('about.reading'))
    expect(w.text()).toContain('https://example.org/b')
  })
})

describe('NewsPage', () => {
  it('shows every version, the installed one marked, and B closes it', async () => {
    bridge.news.mockResolvedValue([
      { version: '0.0.2', en: ['Two'], it: ['Due'] },
      { version: '0.0.1', en: ['One'], it: ['Uno'] },
    ])
    const w = show(NewsPage)
    expect(w.text()).toContain(t('about.reading'))
    await flushPromises()
    expect(w.text()).not.toContain(t('about.reading'))
    const blocks = w.findAll('[data-slot="ed-block"]').map(b => b.text())
    expect(blocks[0]).toContain(t('about.news.installed'))
    expect(blocks[0]).toContain('Two')
    expect(blocks[1]).not.toContain(t('about.news.installed'))
    expect(blocks[1]).toContain('One')
    dispatchNav('back')
    expect(w.emitted('close')).toHaveLength(1)
  })

  it('says there is nothing to show only when the notes were read', async () => {
    bridge.news.mockResolvedValue([])
    const empty = show(NewsPage)
    await flushPromises()
    expect(empty.text()).toContain(t('about.noNews'))
    bridge.news.mockRejectedValue('unreadable')
    const failed = show(NewsPage)
    await flushPromises()
    expect(bridge.failWith).toHaveBeenCalledExactlyOnceWith('unreadable')
    expect(failed.text()).not.toContain(t('about.noNews'))
    expect(failed.text()).not.toContain(t('about.reading'))
  })

  it('notes that cannot be read: it says so, and the note takes the focus nothing holds (TV)', async () => {
    let fail: (e: unknown) => void = () => {}
    bridge.news.mockImplementation(() => new Promise((_, no) => (fail = no)))
    const w = show(NewsPage)
    await flushPromises()
    // In TV the way back is not drawn: nothing in the page holds the focus while it reads.
    const way = document.querySelector<HTMLElement>('[data-slot="ed-appbar__back"]')!
    way.style.visibility = 'hidden'
    way.blur()
    fail('unreadable')
    await flushPromises()
    expect(bridge.failWith).toHaveBeenCalledExactlyOnceWith('unreadable')
    expect(w.text()).toContain(t('about.newsFailed'))
    expect(document.activeElement?.textContent?.trim()).toBe(t('about.newsFailed'))
  })
})
