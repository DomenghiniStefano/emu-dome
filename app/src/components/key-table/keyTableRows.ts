// G12 «Tabella dei tasti»: what the table lists, pure. With the keyboard in use two groups, as C01
// names them: «Gioco» (the console's buttons and the key each has, the user's remaps included)
// and «Scorciatoie» (the keyboard's fixed keys, the one table of Rust). With a controller in use
// one group: its shortcuts («L3 + …»), from the bindings in force. Which buttons a console has
// is Rust's (`console_buttons`, generated); never a list here.
import type { Button, ComboRow, ConsoleId, PadFamily, Pos } from '@/emu'
import consoleButtons from '@/generated/console-buttons.json'
import { t } from '@/i18n'
import { keyboardRememberLines, padRememberLines } from '@/components/controls/shortcutLines'
import { isDualScreen } from '@/components/touch/touchLayout'
import { buttonName, keyName, posName } from '@/lib/controls'

export interface KeyRow {
  id: string
  /** What it does: a game button's name, a shortcut's short name. */
  name: string
  /** What to press: «X», «F1», «L3 + RB». */
  chip: string
}

export interface KeyGroup {
  id: 'game' | 'shortcuts' | 'pad' | 'sticks'
  title: string
  /** A line under the title (the controller's «Tieni premuto L3 e premi un tasto»). */
  hint?: string
  rows: KeyRow[]
}

const BUTTONS = consoleButtons as Readonly<Record<ConsoleId, readonly Button[]>>

/** A button's name in this table: ZL / ZR plain (only the 3DS lists them here, so the remap page's
 * «(solo 3DS)» says nothing). */
function rowName(button: Button): string {
  if (button === 'l2') return t('keyTable.zl')
  if (button === 'r2') return t('keyTable.zr')
  return buttonName(button)
}

/** The console's buttons, each with the keys that press it (`keymap`: key code → button). */
export function gameRows(console: ConsoleId, keymap: Readonly<Record<string, Button>>): KeyRow[] {
  return BUTTONS[console].map(button => {
    const keys = Object.entries(keymap)
      .filter(([, b]) => b === button)
      .map(([code]) => keyName(code))
    return {
      id: button,
      name: rowName(button),
      chip: keys.length ? keys.join(' / ') : t('controls.none'),
    }
  })
}

/** A 3DS's two sticks, the Circle Pad and the C-stick: the rows get their chip from the caller. */
function stickRows(console: ConsoleId, chips: readonly [string, string]): KeyRow[] {
  if (console !== '3ds') return []
  return [
    { id: 'circlePad', name: t('touch.circlePad'), chip: chips[0] },
    { id: 'cStick', name: t('touch.cStick'), chip: chips[1] },
  ]
}

/** The keyboard's table: the game's buttons (a 3DS's sticks too, which no key moves), then the
 * shortcuts. */
export function keyboardGroups(
  console: ConsoleId,
  keymap: Readonly<Record<string, Button>>,
): KeyGroup[] {
  const none = t('controls.none')
  return [
    {
      id: 'game',
      title: t('keyTable.game'),
      rows: [...gameRows(console, keymap), ...stickRows(console, [none, none])],
    },
    {
      id: 'shortcuts',
      title: t('keyTable.shortcuts'),
      rows: keyboardRememberLines(isDualScreen(console)).map(l => ({
        id: l.key,
        name: l.name,
        chip: l.chip,
      })),
    },
  ]
}

/** A controller's table: on a 3DS the sticks (left: Circle Pad, right: C-stick, fixed bindings),
 * then the shortcuts held with its shortcut button. */
export function padGroups(
  family: PadFamily,
  modifier: Pos,
  combos: ComboRow[],
  console?: ConsoleId,
): KeyGroup[] {
  const rows = padRememberLines(family, modifier, combos).map(l => ({
    id: l.key,
    name: l.name,
    chip: l.chip,
  }))
  const hint = t('qm.shortcutsHint', { modifier: posName(family, modifier, false) })
  const sticks = console
    ? stickRows(console, [t('keyTable.leftStick'), t('keyTable.rightStick')])
    : []
  const shortcuts: KeyGroup = { id: 'pad', title: t('qm.shortcuts'), hint, rows }
  if (sticks.length === 0) return [shortcuts]
  return [{ id: 'sticks', title: t('keyTable.sticks'), rows: sticks }, shortcuts]
}
