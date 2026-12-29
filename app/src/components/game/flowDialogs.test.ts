import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Component } from 'vue'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { dispatchNav } from '@/nav'
import { DS_TEXTS } from '@/design-system/lib/texts'
import CloudInUseDialog from '@/components/cloud/CloudInUseDialog.vue'
import ClosingAsk from '@/components/closing/ClosingAsk.vue'
import CrashDialog from './CrashDialog.vue'
import ResumeDialog from './ResumeDialog.vue'
import SaveBrokenDialog from './SaveBrokenDialog.vue'
import StartFailedDialog from './StartFailedDialog.vue'
import { settle } from '@/design-system/components/navHarness'

vi.mock('@/emu', () => ({
  LAST_SLOT: 105,
  isAutoSlot: (s: number) => [0, 102, 103, 104, 105].includes(s),
  emu: {
    settings: { onChanged: () => Promise.resolve(() => {}) },
    listSlots: () => Promise.resolve([{ slot: 0, savedAt: Date.now() - 3600000, thumbUrl: null }]),
  },
}))

const mode = vi.hoisted(() => ({ tv: false }))
vi.mock('@/composables/useUiMode', () => ({
  uiMode: {
    get tv() {
      return mode.tv
    },
    pad: null,
    ask: null,
    confirm: 'right',
  },
}))

// The game flow's Dialogs (Ridisegno 17): over the game Esc is the quick menu's, so it never
// closes them; B (the controller's back) is their way out, unless the Dialog is locked.

let wrapper: ReturnType<typeof mount> | null = null
beforeEach(() => {
  i18n.global.locale.value = 'en'
  mode.tv = false
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

async function open(component: Component, props: Record<string, unknown>) {
  wrapper = mount(component, {
    props,
    global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
    attachTo: document.body,
  })
  await new Promise(r => setTimeout(r, 0))
}

const dialog = () => document.querySelector('[role="dialog"], [role="alertdialog"]')
const focused = () => document.activeElement?.textContent?.trim()
async function esc() {
  document.activeElement?.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'Escape',
      code: 'Escape',
      bubbles: true,
      cancelable: true,
    }),
  )
  await settle()
}
async function back() {
  dispatchNav('back')
  await settle()
}

const failed = { title: 'Pocket Quest', reason: 'x', file: 'a.gba', path: 'D:/a.gba' }
const inUse = {
  id: 'nds:02',
  title: 'Dual Screen Tales',
  kind: 'open',
  device: 'Phone',
  at: Date.now() - 600000,
  opened: true,
}

describe('the game flow’s Dialogs', () => {
  it('G02 takes the first focus on «Got it», stays on Esc, closes once on B', async () => {
    await open(StartFailedDialog, failed)
    expect(focused()).toBe('Got it')
    await esc()
    expect(dialog()).not.toBeNull()
    expect(wrapper?.emitted('close')).toBeUndefined()
    await back()
    await back()
    expect(wrapper?.emitted('close')).toEqual([[]])
  })

  it('G05 over the game stays on Esc and cancels on B', async () => {
    await open(CloudInUseDialog, { ask: inUse })
    expect(focused()).toBe('Play anyway')
    await esc()
    expect(wrapper?.emitted('answer')).toBeUndefined()
    await back()
    expect(wrapper?.emitted('answer')).toEqual([['cancel']])
  })

  it('the slow close takes the focus on «Wait», stays on Esc, and B waits', async () => {
    await open(ClosingAsk, { ask: { kind: 'timeout' } })
    expect(focused()).toBe('Wait')
    await esc()
    expect(wrapper?.emitted('wait')).toBeUndefined()
    await back()
    expect(wrapper?.emitted('wait')).toEqual([[]])
    expect(wrapper?.emitted('closeAnyway')).toBeUndefined()
  })

  it('the failed close is locked: B and Esc leave it open, only its action closes', async () => {
    await open(ClosingAsk, { ask: { kind: 'failed', error: null } })
    expect(focused()).toBe('Close without saving')
    await esc()
    await back()
    expect(dialog()).not.toBeNull()
    expect(wrapper?.emitted()).not.toHaveProperty('closeAnyway')
    expect(wrapper?.emitted()).not.toHaveProperty('wait')
    ;(document.activeElement as HTMLElement).click()
    expect(wrapper?.emitted('closeAnyway')).toEqual([[]])
  })

  const pocketQuest = {
    game: { title: 'Pocket Quest', consoleId: 'gba', newestSave: 0, stateLoadBlock: null },
  }

  it('the resume question: Esc and a scrim press leave it, B goes back to the library, once', async () => {
    await open(ResumeDialog, pocketQuest)
    expect(focused()).toBe('Resume')
    await esc()
    await scrim()
    expect(dialog()).not.toBeNull()
    expect(wrapper?.emitted('answer')).toBeUndefined()
    await back()
    closeX()
    expect(wrapper?.emitted('answer')).toEqual([['library']])
  })

  it('the resume question: each button gives its own answer', async () => {
    await open(ResumeDialog, pocketQuest)
    press('Resume')
    expect(wrapper?.emitted('answer')).toEqual([['resume']])
    wrapper?.unmount()
    await open(ResumeDialog, pocketQuest)
    press('Restart from the in-game save')
    expect(wrapper?.emitted('answer')).toEqual([['gameSave']])
  })

  it('the resume question names its keys in TV only: A chooses, B goes back to the library', async () => {
    await open(ResumeDialog, pocketQuest)
    expect(document.querySelector('[data-slot="ed-hints"]')).toBeNull()
    wrapper?.unmount()
    mode.tv = true
    await open(ResumeDialog, pocketQuest)
    const bar = document.querySelector('[data-slot="ed-hints"]')
    expect(bar?.textContent).toContain('Choose')
    expect(bar?.textContent).toContain('Back to the Library')
  })

  it('E11 with a save: Esc leaves it, two presses resume once, then B does nothing more', async () => {
    await open(CrashDialog, { consoleId: 'gba', savedAt: Date.now() - 3600000 })
    expect(focused()).toBe('Resume from the automatic save')
    await esc()
    expect(wrapper?.emitted()).not.toHaveProperty('library')
    press('Resume from the automatic save')
    press('Resume from the automatic save')
    await back()
    expect(wrapper?.emitted('resume')).toEqual([[]])
    expect(wrapper?.emitted()).not.toHaveProperty('library')
  })

  it('E11 without a save: B goes back to the library, once with the × too', async () => {
    await open(CrashDialog, { consoleId: 'gba', savedAt: null })
    expect(focused()).toBe('Back to the Library')
    await esc()
    expect(wrapper?.emitted()).not.toHaveProperty('library')
    await back()
    closeX()
    expect(wrapper?.emitted('library')).toEqual([[]])
  })

  it('E04 with a backup is locked: Esc and B leave it, «Use the backup» answers once', async () => {
    await open(SaveBrokenDialog, { title: 'Pocket Quest', backupAt: Date.now() - 86400000 })
    expect(focused()).toBe('Use the backup')
    await esc()
    await back()
    expect(dialog()).not.toBeNull()
    expect(wrapper?.emitted()).not.toHaveProperty('close')
    press('Use the backup')
    press('Play without a save')
    expect(wrapper?.emitted('use')).toEqual([[]])
    expect(wrapper?.emitted()).not.toHaveProperty('play')
  })

  it('E04 without a backup: Esc leaves it, B closes it once with the × too', async () => {
    await open(SaveBrokenDialog, { title: 'Pocket Quest', backupAt: null })
    expect(focused()).toBe('Play without a save')
    await esc()
    expect(wrapper?.emitted()).not.toHaveProperty('close')
    await back()
    closeX()
    expect(wrapper?.emitted('close')).toEqual([[]])
  })
})

/** Presses the button named `name` (its words or its accessible name), if it is still there. */
function press(name: string) {
  const b = [...document.querySelectorAll<HTMLElement>('button')].find(
    x => x.textContent?.trim() === name || x.getAttribute('aria-label') === name,
  )
  b?.click()
}
/** Presses the Dialog's × after B closed it: B and the × together give one answer. B leaves the
 * Dialog drawn (its parent removes it), so the × is still there to press. */
function closeX() {
  const x = document.querySelector<HTMLElement>('[data-slot="ed-dialog__close"]')
  expect(x).not.toBeNull()
  x?.click()
}
async function scrim() {
  await new Promise(r => setTimeout(r, 10))
  document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
  await settle()
}
