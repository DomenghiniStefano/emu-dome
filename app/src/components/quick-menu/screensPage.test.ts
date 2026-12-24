import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { QM_AFTER_TOOLS } from '@/design-system/components/quick-menu'
import ScreenCardView from './ScreenCard.vue'
import ScreenPicks from './ScreenPicks.vue'
import TrialPanel from './TrialPanel.vue'
import type { ScreenCard } from './screenCards'
import { ScreenPickId, type ScreenPick } from './screenPicks'

vi.mock('@/emu', () => ({ emu: {} }))

const global = { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } }
let mounted: VueWrapper | null = null
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

const pick = (id: ScreenPickId, on = false, available = true): ScreenPick => ({
  id,
  label: `qm.picks.${id}`,
  on,
  available,
})

describe('G09 quick picks', () => {
  it('checks the pick in force, chooses on a press, and refuses an unavailable one', async () => {
    const w = mount(ScreenPicks, {
      props: {
        picks: [
          pick(ScreenPickId.Sharp, true),
          pick(ScreenPickId.Soft),
          pick(ScreenPickId.Lcd, false, false),
        ],
      },
      global,
      attachTo: document.body,
    })
    mounted = w
    const cards = w.findAll('[data-slot="ed-card"]')
    expect(cards.map(c => c.attributes('data-state'))).toEqual([
      'checked',
      'unchecked',
      'unchecked',
    ])
    await cards[1]!.trigger('click')
    await cards[2]!.trigger('click')
    expect(w.emitted('pick')).toEqual([[ScreenPickId.Soft]])
  })
  it('leaves every pick unchecked when none is in force', () => {
    mounted = mount(ScreenPicks, {
      props: { picks: [pick(ScreenPickId.Sharp), pick(ScreenPickId.Crt)] },
      global,
    })
    expect(mounted.findAll('[data-state="checked"]')).toHaveLength(0)
  })
})

describe('G09 setting tile', () => {
  const card = (over: Partial<ScreenCard>): ScreenCard => ({
    key: 'video.scale',
    name: { key: 'settings.video.scale.name' },
    value: { key: 'settings.video.scale.option.fit' },
    sub: { key: 'qm.source.game' },
    trial: false,
    locked: false,
    prev: null,
    next: vi.fn(),
    ...over,
  })
  it('steps with its arrows and marks a change in trial', async () => {
    const next = vi.fn()
    mounted = mount(ScreenCardView, { props: { card: card({ next, trial: true }) }, global })
    const [prev, nextButton] = mounted.findAll('button')
    expect(prev!.attributes('aria-disabled')).toBe('true')
    await nextButton!.trigger('click')
    expect(next).toHaveBeenCalledOnce()
    expect(mounted.find('[data-slot="ed-qset__origin"]').text()).toContain(
      i18n.global.t('qm.source.game'),
    )
    expect(mounted.find('[data-slot="ed-setting__mark"]').exists()).toBe(true)
  })
  it('locked: no arrows, the reason in place of the origin', () => {
    mounted = mount(ScreenCardView, {
      props: { card: card({ locked: true, sub: { key: 'qm.needsNative' }, next: null }) },
      global,
    })
    expect(mounted.findAll('button')).toHaveLength(0)
    expect(mounted.find('[data-slot="ed-qset__origin"]').text()).toBe(
      i18n.global.t('qm.needsNative'),
    )
  })
  it('says its note after the source or the lock line, never in its place (#475)', () => {
    const sameAs = { key: 'settingsUi.sameAs', level: { key: 'settingsUi.scope.global' } } as const
    mounted = mount(ScreenCardView, {
      props: { card: card({ sub: sameAs, note: 'qm.reopen' }) },
      global,
    })
    const line = (w: VueWrapper) => w.find('[data-slot="ed-qset__origin"]').text()
    const source = i18n.global.t('settingsUi.sameAs', {
      level: i18n.global.t('settingsUi.scope.global'),
    })
    expect(line(mounted)).toBe(`${source} · ${i18n.global.t('qm.reopen')}`)
    mounted.unmount()
    mounted = mount(ScreenCardView, {
      props: {
        card: card({
          locked: true,
          sub: { key: 'settingsUi.lockedConsole' },
          note: 'qm.reopen',
          next: null,
        }),
      },
      global,
    })
    expect(line(mounted)).toBe(
      `${i18n.global.t('settingsUi.lockedConsole')} · ${i18n.global.t('qm.reopen')}`,
    )
  })
})

describe('the changes in trial', () => {
  const panel = (phone: boolean, tv: boolean) =>
    mount(TrialPanel, {
      props: { title: '1 modifica in prova: Morbido', consoleName: 'Game Boy Advance', phone, tv },
      global,
    })
  it('answers: undo, save for this game, save for the console', async () => {
    const w = panel(false, false)
    mounted = w
    const buttons = w.findAll('button')
    await buttons[0]!.trigger('click')
    await buttons[1]!.trigger('click')
    await w.find('[data-slot="ed-link"]').trigger('click')
    expect(w.emitted('discard')).toHaveLength(1)
    expect(w.emitted('commit')).toEqual([['game'], ['console']])
  })
  it('hands its place in the panel to the Banner (the phone draws it under the tools)', () => {
    mounted = mount(TrialPanel, {
      props: {
        title: '1 modifica in prova: Morbido',
        consoleName: 'Game Boy Advance',
        phone: true,
        tv: false,
        class: QM_AFTER_TOOLS,
      },
      global,
    })
    expect(mounted.get('[data-slot="ed-banner"]').classes()).toContain(QM_AFTER_TOOLS)
  })
  it('puts the console Link under the bar on the desktop, inside the Banner elsewhere', () => {
    const desk = panel(false, false)
    expect(desk.find('[data-slot="ed-banner"] [data-slot="ed-link"]').exists()).toBe(false)
    expect(desk.find('[data-slot="ed-field__help"] [data-slot="ed-link"]').exists()).toBe(true)
    // No empty text line in the desktop's bar.
    expect(desk.find('[data-slot="ed-banner__text"]').exists()).toBe(false)
    desk.unmount()
    for (const [phone, tv] of [
      [true, false],
      [false, true],
    ] as const) {
      const w = panel(phone, tv)
      expect(w.find('[data-slot="ed-banner"] [data-slot="ed-link"]').exists()).toBe(true)
      expect(w.find('[data-slot="ed-field__help"]').exists()).toBe(false)
      w.unmount()
    }
  })
})
