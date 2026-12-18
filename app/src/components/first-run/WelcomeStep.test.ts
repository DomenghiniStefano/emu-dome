import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { i18n } from '@/i18n'
import { nextMillisecond, track, useNavHarness } from '@/design-system/components/navHarness'
import WelcomeStep from './WelcomeStep.vue'

vi.mock('@/emu', () => ({
  emu: { settings: { onChanged: () => Promise.resolve(() => {}) } },
}))

useNavHarness()

const settle = async () => {
  for (let i = 0; i < 6; i++) await nextTick()
  await new Promise(r => setTimeout(r, 0))
}
const OPTIONS = [
  { id: 'auto', text: 'System (English)' },
  { id: 'it', text: 'Italiano' },
  { id: 'en', text: 'English' },
]

describe('WelcomeStep on the phone', () => {
  it('closes the language sheet on the choice, the choice sent', async () => {
    i18n.global.locale.value = 'en'
    const w = track(
      mount(WelcomeStep, {
        props: { phone: true, lang: 'auto', langOptions: OPTIONS },
        global: { plugins: [i18n] },
        attachTo: document.body,
      }),
    )
    await settle()
    nextMillisecond()
    document.querySelector<HTMLElement>('[aria-haspopup="dialog"]')?.click()
    await settle()
    const italiano = [...document.querySelectorAll<HTMLInputElement>('input[type="radio"]')].find(
      r => r.value === 'it',
    )
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
    nextMillisecond()
    italiano?.click()
    await settle()
    expect(w.emitted('lang')).toEqual([['it']])
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })
})
