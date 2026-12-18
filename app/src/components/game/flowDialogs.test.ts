import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Component } from 'vue'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { dispatchNav } from '@/nav'
import { DS_TEXTS } from '@/design-system/lib/texts'
import CloudInUseDialog from '@/components/cloud/CloudInUseDialog.vue'
import ClosingAsk from '@/components/closing/ClosingAsk.vue'
import StartFailedDialog from './StartFailedDialog.vue'

vi.mock('@/emu', () => ({
  emu: { settings: { onChanged: () => Promise.resolve(() => {}) } },
}))

// The game flow's Dialogs (Ridisegno 17): over the game Esc is the quick menu's, so it never
// closes them; B (the controller's back) is their way out, unless the Dialog is locked.

let wrapper: ReturnType<typeof mount> | null = null
beforeEach(() => {
  i18n.global.locale.value = 'en'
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

const settle = () => new Promise(r => setTimeout(r, 0))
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
})
