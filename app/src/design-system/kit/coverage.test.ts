// @vitest-environment node
// The Kit page covers the whole design system: every component folder has its section, and every
// section has its group on the review board (review.ts). A card that adds a component adds its
// section in the same commit, or this fails.
import { describe, expect, it } from 'vitest'
import { SECTION_GROUPS } from './review'

const folders = Object.keys(import.meta.glob('../components/*/index.ts')).map(f =>
  f.replace(/^\.\.\/components\/([^/]+)\/index\.ts$/, '$1'),
)
const sections = Object.keys(import.meta.glob('./sections/*Section.vue')).map(f =>
  f.replace(/^\.\/sections\/(\w+)Section\.vue$/, '$1'),
)

// A folder whose components the Kit shows in another card's section: the Kit has no card of its
// own for them.
const SHOWN_IN: Record<string, string> = {
  'action-bar': 'QuickMenu', // the quick menu's action row
  'cloud-status': 'AppShell', // Ridisegno 2 · 02: the Cloud's state is part of the package's AppShell
  field: 'Input', // Field, FieldNote, Unavailable: the Input card's field
  list: 'ListItem',
  text: 'Foundations', // the text roles
}

/** `cover-tile` → `CoverTile`; the Kit's own spelling where it is one word (`buttonbar`, `sidenav`). */
const sectionOf = (folder: string) =>
  SHOWN_IN[folder] ??
  { buttonbar: 'ButtonBar', sidenav: 'SideNav' }[folder] ??
  folder.replace(/(^|-)(\w)/g, (_, _dash: string, c: string) => c.toUpperCase())

describe('Kit coverage', () => {
  it('finds the folders and the sections', () => {
    expect(folders.length).toBeGreaterThan(40)
    expect(sections.length).toBeGreaterThan(40)
  })

  it('has a section for every component folder', () => {
    const missing = folders.filter(f => !sections.includes(sectionOf(f)))
    expect(missing).toEqual([])
  })

  it('has a group for every section', () => {
    expect(sections.filter(s => !(s in SECTION_GROUPS))).toEqual([])
  })

  it('maps a folder name to its section', () => {
    expect(sectionOf('cover-tile')).toBe('CoverTile')
    expect(sectionOf('buttonbar')).toBe('ButtonBar')
    expect(sectionOf('field')).toBe('Input')
  })
})
