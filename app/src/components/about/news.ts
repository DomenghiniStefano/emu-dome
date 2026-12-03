// «Novità» (`about.news`, Trello #209), pure: which lines of a version's notes the page shows. The
// notes come from Rust (`release-notes.json`, read at build time): nothing of them is typed here.
import type { ReleaseNotes } from '@/emu'

/** A version's lines in the interface's language: Italian for Italian, English for the rest. */
export const newsLines = (n: ReleaseNotes, locale: string): string[] =>
  locale === 'it' ? n.it : n.en

/** Whether `n` is the version that runs (the page marks it). */
export const isInstalled = (n: ReleaseNotes, version: string): boolean => n.version === version
