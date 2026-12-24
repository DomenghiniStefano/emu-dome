import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { i18n } from '@/i18n'
import { library } from '@/lib/library'
import { nextMillisecond, track, useNavHarness } from '@/design-system/components/navHarness'
import GamesStep from './GamesStep.vue'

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
vi.mock('@/composables/useAddGames', () => ({
  useAddGames: () => ({ busy: ref(null), addFolder: () => {}, addFiles: () => {} }),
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
const xOf = (path: string) =>
  document.querySelector<HTMLElement>(`[aria-label="Remove: ${path}"]`) ?? undefined

describe('GamesStep, a folder removed', () => {
  it('moves the focus to the next X, else the previous one, else «Add a folder»', async () => {
    i18n.global.locale.value = 'en'
    library.folders = [folder('A'), folder('B'), folder('C')]
    track(
      mount(GamesStep, {
        props: { phone: false },
        global: { plugins: [i18n] },
        attachTo: document.body,
      }),
    )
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
    expect(document.activeElement?.textContent?.trim()).toBe(i18n.global.t('firstRun.games.add'))
  })
})
