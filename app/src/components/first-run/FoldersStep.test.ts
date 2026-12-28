import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { i18n } from '@/i18n'
import { library } from '@/lib/library'
import { nextMillisecond, track, useNavHarness } from '@/design-system/components/navHarness'
import type { FoldersState } from './steps'
import FoldersStep from './FoldersStep.vue'

vi.mock('@/emu', () => ({
  emu: {
    settings: { onChanged: () => Promise.resolve(() => {}) },
    // The backend's answer: the library without the folder (its event comes before the reply).
    library: {
      removeFolder: async (path: string) => {
        const { library } = await import('@/lib/library')
        library.folders = library.folders.filter(f => f.path !== path)
      },
    },
  },
}))

useNavHarness()

const settle = async () => {
  for (let i = 0; i < 6; i++) await nextTick()
  await new Promise(r => setTimeout(r, 0))
}
const folder = (path: string) => ({
  path,
  name: path,
  title: path,
  picked: false,
  access: 'reachable' as const,
})
const game = (id: string, path: string) => ({ id, console: 'gba', path, title: id, hidden: false })
const xOf = (path: string) =>
  document.querySelector<HTMLElement>(`[aria-label="Remove: ${path}"]`) ?? undefined
const status = () => document.querySelector('[role="status"]')?.textContent?.trim()

function show(state: FoldersState) {
  return track(
    mount(FoldersStep, {
      props: { titleId: 't', state, touch: false, adding: false, addingFiles: false },
      global: { plugins: [i18n] },
      attachTo: document.body,
    }),
  )
}

beforeEach(() => {
  i18n.global.locale.value = 'en'
  library.summary = null
  library.games = [game('a', 'A/a.gba'), game('b', 'B/b.gba'), game('c', 'C/c.gba')] as never
  library.folders = [folder('A'), folder('B'), folder('C')]
})

describe('FoldersStep', () => {
  it('a folder removed moves the focus to the next X, else the previous one, else «Add a folder»', async () => {
    show('found')
    await settle()
    const press = async (path: string) => {
      xOf(path)?.focus()
      nextMillisecond()
      xOf(path)?.click()
      await settle()
    }
    await press('B')
    expect(document.activeElement).toBe(xOf('C'))
    await press('C')
    expect(document.activeElement).toBe(xOf('A'))
    await press('A')
    expect(document.activeElement?.textContent?.trim()).toBe('Add a folder…')
  })

  it('says the end of a search (its title), nothing at the mount', async () => {
    const w = show('search')
    await settle()
    expect(status()).toBe('')
    await w.setProps({ state: 'found' })
    await settle()
    expect(status()).toBe('3 games found')
    const none = show('found')
    await settle()
    expect(none.find('[role="status"]').text()).toBe('')
  })

  it('a search ending with no game is said too', async () => {
    library.games = [] as never
    const w = show('search')
    await settle()
    await w.setProps({ state: 'none' })
    await settle()
    expect(status()).toBe('No games found')
  })

  it('a folder of encrypted 3DS games only says so; mixed with unknown files, the plain line', async () => {
    library.games = [] as never
    library.folders = [folder('Games')]
    library.summary = {
      added: 0,
      perConsole: {},
      skipped: { encrypted: 2, unrecognised: 0, unavailable: 0 },
    }
    const w = show('none')
    await settle()
    expect(w.text()).toContain('holds only encrypted 3DS games')
    library.summary = {
      ...library.summary,
      skipped: { encrypted: 2, unrecognised: 1, unavailable: 0 },
    }
    await settle()
    expect(w.text()).toContain('holds no files EmuDome knows')
  })
})
