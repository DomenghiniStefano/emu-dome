import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import CloseUnsavedDialog from './CloseUnsavedDialog.vue'
import type { QuickSlot, ResumePoint } from './closeAsk'
import { settle } from '@/design-system/components/navHarness'

vi.mock('@/emu', () => ({
  AUTO_SLOT: 0,
  isAutoSlot: (s: number) => [0, 102, 103, 104, 105].includes(s),
  emu: { settings: { onChanged: () => Promise.resolve(() => {}) } },
}))

let wrapper: ReturnType<typeof mount> | null = null
beforeEach(() => {
  i18n.global.locale.value = 'en'
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

/** The dialog's body text, once it is open. */
async function bodyFor(resume: ResumePoint, quick: QuickSlot | null = null): Promise<string> {
  wrapper = mount(CloseUnsavedDialog, {
    props: { resume, quick },
    global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
    attachTo: document.body,
  })
  await settle()
  return (
    document
      .querySelector('[role="alertdialog"] [data-slot="ed-dialog__text"]')
      ?.textContent?.trim() ?? ''
  )
}

describe('CloseUnsavedDialog', () => {
  it('names the newest save the next open resumes from, with its time', async () => {
    const now = new Date()
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0).getTime()
    expect(await bodyFor({ at, auto: false })).toMatch(
      /^If you close without saving, you resume from your most recent save, made today at /,
    )
  })

  it('says what «Salva e chiudi» replaces, and names an automatic save as such', async () => {
    const text = await bodyFor({ at: Date.now(), auto: true }, { slot: 3, taken: true })
    expect(text).toMatch(/^“Save and close” replaces slot 3\. .* the automatic save from today, /)
  })

  it('does not say «replaces» of an empty slot', async () => {
    const text = await bodyFor({ at: Date.now(), auto: true }, { slot: 2, taken: false })
    expect(text).toContain('saves to slot 2.')
  })

  it('adds the date when the newest save is not from today', async () => {
    const at = new Date(2020, 2, 12, 19, 2).getTime()
    const text = await bodyFor({ at, auto: false })
    expect(text).toContain('your most recent save, made ')
    expect(text).not.toContain('today')
    expect(text).toContain('2020')
  })

  it('says there is no save and the game starts from the beginning', async () => {
    expect(await bodyFor('none')).toBe('You have no saves. The game starts from the beginning.')
  })

  it('says the progress will not be saved when the saves could not be read', async () => {
    expect(await bodyFor('unknown')).toBe('You’ll lose the progress since your last save.')
  })

  it('is in Italian too', async () => {
    i18n.global.locale.value = 'it'
    expect(await bodyFor('none')).toBe('Non hai salvataggi. Il gioco si avvia dall’inizio.')
  })

  it('is the basic Dialog with its three actions, «Salva e chiudi» taking the first focus', async () => {
    await bodyFor('none')
    const foot = [...document.querySelectorAll('[data-slot="ed-dialog__foot"] button')]
    expect(foot.map(b => b.textContent?.trim())).toEqual([
      'Cancel',
      'Close without saving',
      'Save and close',
    ])
    expect(document.activeElement).toBe(foot[2])
    ;(foot[1] as HTMLElement).click()
    expect(wrapper?.emitted('answer')).toEqual([['discard']])
  })

  it('stacks them on the phone, «Salva e chiudi» on top', async () => {
    document.documentElement.dataset.density = 'touch'
    try {
      await bodyFor('none')
      const foot = [...document.querySelectorAll('[data-slot="ed-dialog__foot"] button')]
      expect(foot.map(b => b.textContent?.trim())).toEqual([
        'Save and close',
        'Close without saving',
        'Cancel',
      ])
      expect(document.activeElement).toBe(foot[0])
    } finally {
      delete document.documentElement.dataset.density
    }
  })

  it('cancels by «Annulla», once', async () => {
    await bodyFor('none')
    const cancel = [
      ...document.querySelectorAll<HTMLElement>('[data-slot="ed-dialog__foot"] button'),
    ][0]
    cancel?.click()
    cancel?.click()
    expect(wrapper?.emitted('answer')).toEqual([['cancel']])
  })

  it('cancels by Esc, once, though Esc also arrives as a back step', async () => {
    await bodyFor('none')
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }),
    )
    await settle()
    expect(wrapper?.emitted('answer')).toEqual([['cancel']])
  })
})
