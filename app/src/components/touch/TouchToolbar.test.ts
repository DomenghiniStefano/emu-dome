import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import TouchToolbar from './TouchToolbar.vue'

vi.mock('@/emu', () => ({
  emu: { settings: { onChanged: () => Promise.resolve(() => {}) } },
}))

// Ridisegno 20 (frames r07-c06-…): the tools' Card, «Altro» on the phone (a sheet): the layout's
// tools first, then the picked element's, then «Ripristina» and «Esci» in danger after the
// separator, and the note on why a screen has fewer tools.
let wrapper: ReturnType<typeof mount> | null = null
beforeEach(() => {
  i18n.global.locale.value = 'it'
  document.documentElement.dataset.density = 'touch'
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  delete document.documentElement.dataset.density
})

const settle = () => new Promise(r => setTimeout(r, 0))
const base = {
  where: 'Nintendo DS, in verticale',
  turnHint: 'Gira il telefono per sistemare anche la disposizione in orizzontale.',
  canUndo: false,
  canRedo: false,
  picked: true,
  screenPicked: true,
  canRemove: false,
  canAdd: false,
  panel: null,
  busy: false,
  canSave: true,
}

async function open(props: Partial<typeof base> = {}) {
  wrapper = mount(TouchToolbar, {
    props: { ...base, ...props },
    global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
    attachTo: document.body,
  })
  await settle()
  return wrapper
}
const button = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('button')].find(
    b => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === name,
  )!
const items = () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
const word = (i: HTMLElement) =>
  i.querySelector('[data-slot="ed-menu__label"] span')?.textContent?.trim()

describe('TouchToolbar', () => {
  it('heads the card with where the layout is for and the hint to turn the phone', async () => {
    const w = await open()
    expect(w.find('h2').text()).toBe('Nintendo DS, in verticale')
    expect(w.text()).toContain('Gira il telefono')
    expect(w.find('[role="toolbar"]').attributes('aria-label')).toBe('Strumenti della disposizione')
  })

  it('«Altro» with a screen picked: its tools, the danger ones after the separator, the note', async () => {
    await open()
    button('Altro').click()
    await settle()
    // The test's document measures no room: every tool goes into «Altro».
    expect(items().map(word)).toEqual([
      'Annulla l’ultima modifica',
      'Ripeti',
      'Aggiungi',
      'Dimensione',
      'Ripristina la disposizione predefinita',
      'Esci senza salvare',
    ])
    // The two danger items come after the separator.
    const all = [...document.querySelectorAll('[role=menuitem], [data-slot="ed-menu__sep"]')]
    expect(all.findIndex(e => e.getAttribute('role') !== 'menuitem')).toBe(4)
    // «Aggiungi» keeps its place, with why it cannot act.
    expect(items()[2]!.textContent).toContain('Non hai tolto nessun pulsante.')
    expect(document.querySelector('[data-slot="ed-dialog__note"]')?.textContent?.trim()).toBe(
      'Puoi solo spostare e ridimensionare lo schermo.',
    )
  })

  it('× «Esci senza salvare» leads the toolbar; it waits while a save is on its way', async () => {
    const w = await open({ busy: true })
    const first = w.find('[role="toolbar"]').element.querySelector('button')!
    expect(first.getAttribute('aria-label')).toBe('Esci senza salvare')
    first.click()
    await settle()
    expect(w.emitted('discard')).toBeUndefined()
    await w.setProps({ busy: false })
    first.click()
    await settle()
    expect(w.emitted('discard')).toHaveLength(1)
  })

  it('a tool that cannot act does nothing; one that can says so to the editor', async () => {
    const w = await open({ screenPicked: false, canRemove: true })
    button('Altro').click()
    await settle()
    items()
      .find(i => word(i) === 'Annulla l’ultima modifica')!
      .click()
    await settle()
    expect(w.emitted('undo')).toBeUndefined()
    // An unavailable item leaves «Altro» open.
    items()
      .find(i => word(i) === 'Togli')!
      .click()
    await settle()
    expect(w.emitted('remove')).toHaveLength(1)
  })

  it('«Ripristina…» and «Esci senza salvare» say so to the editor, whatever is picked', async () => {
    const w = await open({ picked: false, screenPicked: false })
    for (const [name, event] of [
      ['Ripristina la disposizione predefinita', 'reset'],
      ['Esci senza salvare', 'discard'],
    ] as const) {
      button('Altro').click()
      await settle()
      items()
        .find(i => word(i) === name)!
        .click()
      await settle()
      await settle()
      expect(w.emitted(event)).toHaveLength(1)
    }
  })
})
