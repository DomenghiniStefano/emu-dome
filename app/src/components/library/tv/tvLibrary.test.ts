import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { i18n } from '@/i18n'
import { focusInitial } from '@/nav'
import { track, useNavHarness } from '@/design-system/components/navHarness'
import type { LibraryGame } from '@/emu'
import { tvLibraryAt } from './tvLibraryAt'
import TvLibrary from './TvLibrary.vue'

vi.mock('@/emu', () => ({
  emu: { onMenu: () => Promise.resolve(() => {}) },
  AUTO_SLOT: 0,
  isAutoSlot: (s: number) => s === 0,
}))
vi.mock('@/components/library/useResumePoints', () => ({
  useResumePoints: () => ref({ pocket: { slot: 0, thumbUrl: null, none: false } }),
}))

useNavHarness()

const settle = async () => {
  for (let i = 0; i < 6; i++) await nextTick()
}
const pocket = {
  id: 'pocket',
  console: 'gba',
  title: 'Pocket Quest',
  colour: '#3d4a6d',
  cover: 'generated',
  coverUrl: null,
  folder: 'C:/Games',
  available: true,
  hidden: false,
  favourite: false,
  lastPlayed: Date.now() - 60_000,
  playTimeSecs: 3 * 3600,
  hasIcon: false,
} as unknown as LibraryGame

async function mountLibrary(): Promise<HTMLElement> {
  i18n.global.locale.value = 'en'
  const w = track(
    mount(TvLibrary, {
      props: { games: [pocket], returnTo: null, menuFor: null },
      global: { plugins: [i18n] },
      attachTo: document.body,
    }),
  )
  await settle()
  return w.element.parentElement!
}

describe('TvLibrary, its head (r02 L01 `-t`)', () => {
  it('says the time and the last game, nothing before them', async () => {
    const root = await mountLibrary()
    const meta = root.querySelector('[data-slot="ed-hero__meta"]')!.textContent
    expect(meta).toMatch(/^3 h played · last played: \S/)
  })

  it('«Resume» starts the focus and the keys’ bar says it; «Game details» is its own words', async () => {
    const root = await mountLibrary()
    focusInitial(root)
    expect(document.activeElement?.textContent?.trim()).toBe('Resume')
    expect(tvLibraryAt.value).toBe('resume')
    const details = [...root.querySelectorAll<HTMLElement>('button')].find(
      b => b.textContent?.trim() === 'Game details',
    )!
    details.focus()
    expect(tvLibraryAt.value).toBe('details')
  })
})
