// C01 «Scorciatoie da ricordare»: one line per shortcut, what to press and its short name. The
// controller's come from the bindings in force (`DEFAULT_COMBOS` with `pad.combos`), the
// keyboard's from its one table (keyboard.ts): never a list here. `chip` is the text (the key
// table, G12), `keys` the same as Kbds (C01): alternatives, each a row of keys pressed together.
import type { ComboRow, PadFamily, Pos } from '@/emu'
import { KbdShape } from '@/design-system/components/kbd'
import type { TesterKey } from '@/design-system/components/tester-card'
import { comboText, keyName, shortName, slotPairText } from '@/lib/controls'
import { t } from '@/i18n'
import { KEYBOARD_SHORTCUTS, shortcutLines, type KeyAction } from '@/lib/keyboard'
import { codeKey, posKey } from './testerKeys'

export interface RememberLine {
  key: KeyAction | 'slot'
  /** What to press («L3 + RB», «F1»). */
  chip: string
  /** The same as Kbds: each alternative a row of keys pressed together (L3 RB; F2, F3). */
  keys: TesterKey[][]
  name: string
}

/** The keys of a combo: the shortcut button, then the button pressed with it. */
const comboKeys = (family: PadFamily, modifier: Pos, ...pos: Pos[]): TesterKey[] => [
  posKey(family, modifier),
  ...pos.map(p => posKey(family, p)),
]

function padLine(
  family: PadFamily,
  modifier: Pos,
  action: KeyAction | 'slot',
  items: ComboRow[],
): Pick<RememberLine, 'chip' | 'keys'> {
  const pos = (id: string) => items.find(c => c.hotkey === id)?.pos ?? null
  if (action === 'slot') {
    const [prev, next] = [pos('prev_slot'), pos('next_slot')]
    const both = prev === 'left' && next === 'right'
    const pair = [prev, next].filter((p): p is Pos => p !== null)
    return {
      chip: slotPairText(family, modifier, prev, next),
      keys: both
        ? [comboKeys(family, modifier, 'left', 'right')]
        : pair.map(p => comboKeys(family, modifier, p)),
    }
  }
  // The menu always opens with Home, whatever its combo.
  if (action === 'menu') {
    const home = t('flow.hintHome')
    return { chip: home, keys: [[{ id: 'home', label: home, shape: KbdShape.Shoulder }]] }
  }
  const p = items[0]?.pos ?? null
  return { chip: comboText(family, modifier, p), keys: p ? [comboKeys(family, modifier, p)] : [] }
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
    ...padLine(family, modifier, l.action, l.items),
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
    chip: l.items.map(k => keyName(k.code)).join(' / '),
    keys: l.items.map(k => [codeKey(k.code)]),
    name: shortName(l.action),
  }))
}
