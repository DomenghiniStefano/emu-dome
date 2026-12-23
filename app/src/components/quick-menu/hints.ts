// Hints show only the input in use (quick menu, 18/11): Esc with mouse and keyboard, B with a
// controller, none on touch; the same for the search's keys.
import type { ComboRow, HotkeyId, Pos } from '@/emu'
import type { MessageKey } from '@/i18n/typed'
import type { TesterKey } from '@/design-system/components/tester-card'
import { codeKey, comboKeys, slotPairKeys } from '@/components/controls/testerKeys'
import type { InputMode } from '@/lib/inputMode'
import { KEYBOARD_SHORTCUTS, type KeyAction } from '@/lib/keyboard'

/** The message key of the key that goes back or resumes, or null on touch. */
export function backKeyLabel(mode: InputMode): MessageKey | null {
  switch (mode) {
    case 'keyboard':
      return 'flow.hintEsc'
    case 'controller':
      return 'controls.button.b'
    case 'touch':
      return null
  }
}

/** The message keys of the keys that open the search (X01, #32): Ctrl K, Y, none on touch. */
export function searchKeyLabels(mode: InputMode): MessageKey[] {
  switch (mode) {
    case 'keyboard':
      return ['search.key.ctrl', 'search.key.k']
    case 'controller':
      return ['controls.button.y']
    case 'touch':
      return []
  }
}

/** The entries of the desktop's main screen that have a shortcut (G12, mockup C). */
export type MenuHint = 'save' | 'load' | 'slots' | 'ff' | 'shot' | 'full' | 'keys'
/** Each one's keys as Kbds with the input in use (alternatives, each a row of keys pressed
 * together); an entry with none is left out. */
export type MenuHints = Partial<Record<MenuHint, TesterKey[][]>>

/** The shortcuts each entry stands for (the slot pair is one entry). */
const ACTIONS: Record<MenuHint, KeyAction[]> = {
  save: ['save'],
  load: ['load'],
  slots: ['prev_slot', 'next_slot'],
  ff: ['ff_hold'],
  shot: ['screenshot'],
  full: ['fullscreen'],
  keys: ['keytable'],
}

/**
 * The key to show at the right of each entry: the keyboard's with the mouse and keyboard, the
 * controller's combo with a controller (none for what only the keyboard has: full screen, the key
 * table), nothing on touch. The one table of keys is keyboard.ts's; the combos are the bindings in
 * force.
 */
export function menuHints(mode: InputMode, combos: readonly ComboRow[], modifier: Pos): MenuHints {
  const hints: MenuHints = {}
  for (const [hint, actions] of Object.entries(ACTIONS) as [MenuHint, KeyAction[]][]) {
    const keys =
      mode === 'keyboard'
        ? keysOf(actions)
        : mode === 'controller'
          ? comboOf(actions, combos, modifier)
          : []
    if (keys.length) hints[hint] = keys
  }
  return hints
}

function keysOf(actions: KeyAction[]): TesterKey[][] {
  return actions.flatMap(a =>
    KEYBOARD_SHORTCUTS.filter(k => k.action === a && k.status !== 'later').map(k => [
      codeKey(k.code),
    ]),
  )
}

function comboOf(actions: KeyAction[], combos: readonly ComboRow[], modifier: Pos): TesterKey[][] {
  const pos = (a: KeyAction) => combos.find(c => c.hotkey === a)?.pos ?? null
  const hotkeys = actions.filter(
    (a): a is HotkeyId => a !== 'fullscreen' && a !== 'keytable' && a !== 'inputdisplay',
  )
  if (hotkeys.length !== actions.length) return []
  if (hotkeys.length === 2)
    return slotPairKeys('generic', modifier, pos(hotkeys[0]!), pos(hotkeys[1]!))
  const only = pos(hotkeys[0]!)
  return only ? [comboKeys('generic', modifier, only)] : []
}
