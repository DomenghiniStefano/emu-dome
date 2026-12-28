// The shortcuts' lines of the keyboard's hub (C01 «Scorciatoie da tastiera») and the key table
// (G12): one line per shortcut, what to press and its short name. The
// controller's come from the bindings in force (`DEFAULT_COMBOS` with `pad.combos`), the
// keyboard's from its one table (keyboard.ts): never a list here. `keys` is what to press as Kbds
// (C01, the key table G12): alternatives, each a row of keys pressed together.
import type { ComboRow, PadFamily, Pos } from '@/emu'
import { KbdShape } from '@/design-system/components/kbd'
import type { TesterKey } from '@/design-system/components/tester-card'
import { shortName } from '@/lib/controls'
import { t } from '@/i18n'
import { KEYBOARD_SHORTCUTS, shortcutLines, type KeyAction } from '@/lib/keyboard'
import { codeKey, comboKeys, slotPairKeys } from './testerKeys'

export interface RememberLine {
  key: KeyAction | 'slot'
  /** What to press as Kbds: each alternative a row of keys pressed together (L3 RB; F2, F3). */
  keys: TesterKey[][]
  name: string
}

function padKeys(
  family: PadFamily,
  modifier: Pos,
  action: KeyAction | 'slot',
  items: ComboRow[],
): TesterKey[][] {
  const pos = (id: string) => items.find(c => c.hotkey === id)?.pos ?? null
  if (action === 'slot') return slotPairKeys(family, modifier, pos('prev_slot'), pos('next_slot'))
  // The menu always opens with Home, whatever its combo.
  if (action === 'menu')
    return [[{ id: 'home', label: t('flow.hintHome'), shape: KbdShape.Shoulder }]]
  const p = items[0]?.pos ?? null
  return p ? [comboKeys(family, modifier, p)] : []
}

/** A controller's lines: the shortcuts to remember that have a button (the menu always). */
export function padRememberLines(
  family: PadFamily,
  modifier: Pos,
  combos: ComboRow[],
): RememberLine[] {
  const shown = combos.filter(c => c.toRemember && (c.pos !== null || c.hotkey === 'menu'))
  return shortcutLines(shown, c => c.hotkey).map(l => ({
    key: l.action,
    keys: padKeys(family, modifier, l.action, l.items),
    name: shortName(l.action),
  }))
}

/**
 * The keyboard's lines: every key of its table, the slot pair on one line. `dualScreen` false
 * leaves out the keys of the two-screen games (swap, layout, lid) for a game that has one screen.
 */
export function keyboardRememberLines(dualScreen = true): RememberLine[] {
  const keys = KEYBOARD_SHORTCUTS.filter(k => dualScreen || k.status !== 'dualScreen')
  return shortcutLines([...keys], k => k.action).map(l => ({
    key: l.action,
    keys: l.items.map(k => [codeKey(k.code)]),
    name: shortName(l.action),
  }))
}
