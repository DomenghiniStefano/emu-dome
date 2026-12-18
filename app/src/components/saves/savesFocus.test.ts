import { afterEach, describe, expect, it } from 'vitest'
import { focusGameRow } from './savesFocus'

function list(): HTMLElement {
  const root = document.createElement('div')
  root.innerHTML = `
    <input aria-label="Search" />
    <button data-slot="ed-item" data-saves-game="gba:aa">A</button>
    <button data-slot="ed-item" data-saves-game="nds:bb">B</button>
    <button data-slot="ed-item" data-saves-game="3ds:cc">C</button>`
  document.body.append(root)
  return root
}

afterEach(() => (document.body.innerHTML = ''))

describe('focusGameRow (back to the list on the phone)', () => {
  it('focuses the row of the game that was open, not the first one', () => {
    const root = list()
    focusGameRow(root, '3ds:cc')
    expect(document.activeElement?.textContent).toBe('C')
  })

  it('falls back to the first row when that game is no longer listed', () => {
    const root = list()
    focusGameRow(root, 'gb:gone')
    expect(document.activeElement?.textContent).toBe('A')
  })

  it('falls back to the search when the list has no rows', () => {
    const root = document.createElement('div')
    root.innerHTML = '<input aria-label="Search" />'
    document.body.append(root)
    focusGameRow(root, null)
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Search')
  })
})
