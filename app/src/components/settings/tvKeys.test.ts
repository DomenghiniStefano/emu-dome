import { describe, expect, it, vi } from 'vitest'
import { focusInfo, NO_FOCUS, settingsKeys, type ShownPage } from './tvKeys'

vi.mock('@/emu', () => ({ emu: {} }))

const PAGE: ShownPage = {
  searching: false,
  aside: null,
  schemaPage: true,
  overview: false,
  controls: false,
  allSaves: false,
  recentGlobal: false,
  twoLevels: true,
  remapLevels: false,
}

describe('focusInfo', () => {
  const at = (html: string) => {
    document.body.innerHTML = html
    return document.getElementById('f')
  }
  it('knows the categories’ column, the console and a row that opens its page', () => {
    expect(focusInfo(at('<div data-slot="ed-sidenav"><b id="f"></b></div>'), []).inNav).toBe(true)
    expect(
      focusInfo(at('<div data-slot="ed-scope__name"><b id="f"></b></div>'), []).atConsole,
    ).toBe(true)
    const go = '<div data-slot="ed-setting"><b id="f"></b><i data-slot="ed-setting__go"></i></div>'
    expect(focusInfo(at(go), []).go).toBe(true)
  })
  it('tells a changed button row of C02', () => {
    const bind = '<div data-slot="ed-bind"><b id="f"></b><i data-slot="ed-setting__mark"></i></div>'
    expect(focusInfo(at(bind), []).atBind).toEqual({ changed: true })
  })
  it('is nothing with no element', () => {
    expect(focusInfo(null, [])).toEqual(NO_FOCUS)
  })
})

describe('settingsKeys', () => {
  const stepped = { ...NO_FOCUS, atRow: true, atStepped: true }
  it('names change, reset and the levels on a page of rows', () => {
    expect(settingsKeys(stepped, PAGE)).toMatchObject({ change: true, reset: true, levels: true })
  })
  it('names none of them over «Licenze»', () => {
    expect(settingsKeys(stepped, { ...PAGE, aside: 'licences' })).toMatchObject({
      change: false,
      reset: false,
      levels: false,
    })
  })
  it('in the results follows the focused row, with no levels', () => {
    const found = { ...PAGE, searching: true }
    expect(settingsKeys(NO_FOCUS, found).reset).toBe(false)
    expect(settingsKeys(stepped, found)).toMatchObject({ change: true, levels: false })
  })
  it('on «Impostazioni più usate» resets only with a change at «Tutti i giochi»', () => {
    const top = { ...PAGE, schemaPage: false, overview: true }
    expect(settingsKeys(stepped, top).reset).toBe(false)
    expect(settingsKeys(stepped, { ...top, recentGlobal: true }).reset).toBe(true)
  })
  it('never resets the game folders', () => {
    expect(settingsKeys({ ...stepped, atNeverReset: true }, PAGE).reset).toBe(false)
  })
  it('names C02’s own levels', () => {
    const c02 = { ...PAGE, schemaPage: false, controls: true, remapLevels: true }
    expect(settingsKeys(NO_FOCUS, c02).levels).toBe(true)
  })
})
