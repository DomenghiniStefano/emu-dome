// CoverCrop's ways out (the component; coverCrop.test.ts holds the geometry).
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { dispatchNav } from '@/nav'
import { track, useNavHarness, settle } from '@/design-system/components/navHarness'
import CoverCrop from './CoverCrop.vue'

const bridge = vi.hoisted(() => ({ setCoverImage: vi.fn() }))
vi.mock('@/emu', () => ({ emu: { library: { setCoverImage: bridge.setCoverImage } } }))
vi.mock('@/composables/useDeviceLayout', () => ({
  coarsePointer: () => false,
  useDeviceLayout: () => ({ touchDensity: ref(false) }),
}))

useNavHarness()

function show() {
  return track(
    mount(CoverCrop, {
      props: {
        game: 'gba:abc' as never,
        source: {
          source: { kind: 'screenshot', name: 'shot.png' },
          url: 'emu://shot.png',
          width: 240,
          height: 160,
        },
      },
      attachTo: document.body,
      global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
    }),
  )
}

const dialogButton = (text: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="dialog"] button')].find(
    b => b.textContent?.trim() === text || b.getAttribute('aria-label') === text,
  )!
/** Esc on the focused element, as a keyboard sends it. */
const escape = () =>
  (document.activeElement ?? document.body).dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'Escape',
      code: 'Escape',
      bubbles: true,
      cancelable: true,
    }),
  )
/** A press on the scrim, outside the panel (Reka listens a tick after opening). */
async function pressScrim() {
  await new Promise(r => setTimeout(r, 0))
  document
    .querySelector('[data-slot="ed-scrim"]')!
    .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
  await settle()
}
/** Every way back: B, Esc, the ×, «Back». */
async function tryEveryWayBack() {
  dispatchNav('back')
  escape()
  dialogButton('Close').click()
  dialogButton('Back').click()
  await settle()
}
/** `setCoverImage` answering when the test says. */
function pending() {
  let answer: (fail?: unknown) => void = () => {}
  bridge.setCoverImage.mockImplementationOnce(
    () => new Promise<void>((ok, ko) => (answer = fail => (fail ? ko(fail) : ok()))),
  )
  return (fail?: unknown) => answer(fail)
}
async function use() {
  dialogButton('Use this cover').click()
  await settle()
}

beforeEach(() => {
  vi.clearAllMocks()
  i18n.global.locale.value = 'en'
})

describe('CoverCrop’s controller steps', () => {
  it('reach the crop inside its Dialog: R1 zooms, X switches the mode, A on the frame uses it', async () => {
    const w = show()
    await settle()
    const frame = document.querySelector<HTMLElement>('[role="dialog"] [role="img"]')!
    frame.focus()
    const dialog = () => document.querySelector('[role="dialog"]')!.textContent
    expect(dialog()).toContain('Zoom100%')
    dispatchNav('next')
    await settle()
    expect(dialog()).not.toContain('Zoom100%')
    dispatchNav('more')
    await settle()
    expect(
      document.querySelector(
        '[role="dialog"] [data-state="on"], [role="dialog"] [aria-checked="true"]',
      )!.textContent,
    ).toContain('Fill')
    dispatchNav('confirm')
    await settle()
    expect(bridge.setCoverImage).toHaveBeenCalledTimes(1)
    expect(w.emitted('done')).toHaveLength(1)
  })
})

describe('CoverCrop’s arrows off the frame', () => {
  const image = () =>
    document.querySelector('[role="dialog"] [role="img"] img[style]')!.getAttribute('style')

  it('on the zoom Slider move the zoom, not the image', async () => {
    show()
    await settle()
    const slider = document.querySelector<HTMLElement>('[role="dialog"] [role="slider"]')!
    slider.focus()
    const before = Number(slider.getAttribute('aria-valuenow'))
    dispatchNav('right')
    await settle()
    expect(document.activeElement).toBe(slider)
    expect(Number(slider.getAttribute('aria-valuenow'))).toBeGreaterThan(before)
  })

  it('on «Whole / Fill» are the control’s: the image does not pan', async () => {
    show()
    await settle()
    const items = [
      ...document.querySelectorAll<HTMLElement>('[role="dialog"] [data-slot="ed-seg__opt"]'),
    ]
    items[0]!.focus()
    const before = image()
    dispatchNav('right')
    await settle()
    expect(document.activeElement).toBe(items[1])
    // The focus moves along the segments (A chooses); the image stays where it was.
    expect(image()).toBe(before)
    dispatchNav('left')
    await settle()
    expect(document.activeElement).toBe(items[0])
    expect(image()).toBe(before)
  })
})

describe('CoverCrop’s ways out', () => {
  it('a press on the scrim keeps the framing; B goes back', async () => {
    const w = show()
    await settle()
    await pressScrim()
    expect(w.emitted('back')).toBeUndefined()
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
    dispatchNav('back')
    await settle()
    expect(w.emitted('back')).toHaveLength(1)
  })

  it('Esc goes back too', async () => {
    const w = show()
    await settle()
    escape()
    await settle()
    expect(w.emitted('back')).toHaveLength(1)
  })

  it('while the cover is made every way back waits; then it is done', async () => {
    const answer = pending()
    const w = show()
    await settle()
    await use()
    expect(bridge.setCoverImage).toHaveBeenCalledTimes(1)
    await tryEveryWayBack()
    expect(w.emitted('back')).toBeUndefined()
    answer()
    await settle()
    expect(w.emitted('done')).toHaveLength(1)
  })

  it('while the cover is made every way back waits; then its error shows', async () => {
    const answer = pending()
    const w = show()
    await settle()
    await use()
    await tryEveryWayBack()
    expect(w.emitted('back')).toBeUndefined()
    answer({ code: 'coverInvalid', params: { reason: 'missing' } })
    await settle()
    expect(w.emitted('done')).toBeUndefined()
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain(
      i18n.global.t('errorReasons.coverInvalid.missing'),
    )
    dialogButton('Back').click()
    await settle()
    expect(w.emitted('back')).toHaveLength(1)
  })
})
