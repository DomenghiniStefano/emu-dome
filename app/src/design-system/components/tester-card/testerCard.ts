import type { Component } from 'vue'
import type { KbdShape } from '@/design-system/components/kbd'

/** One key of the tester: its id (what `held` names), its name as the connected controller prints
 * it, its shape, and a glyph in place of the name (the d-pad's arrows; `label` then names it), or
 * a short text in place of a name too wide for the cell (`short`, UX decision 68: a generic pad's
 * face letters; `label` stays the full name the status line says). */
export interface TesterKey {
  id: string
  label: string
  shape: KbdShape
  icon?: Component
  short?: string
}

/** The last press: the key's name and what it does in the game (none: «niente»). */
export interface TesterPress {
  button: string
  action?: string
}

// A design system text with `{name}` places (DsTexts' `testerLast`, `testerExit`) cut into its
// words and its places, so the card draws a name (bold, a Kbd) where the language puts it.
export type TextPart = { text: string } | { place: string }

export const textParts = (template: string): TextPart[] =>
  template
    .split(/(\{\w+\})/)
    .filter(part => part !== '')
    .map(part => (/^\{\w+\}$/.test(part) ? { place: part.slice(1, -1) } : { text: part }))
