// The C06 editor's toolbar on a narrow phone (owner: it must never overflow or be clipped),
// pure: which tools fit in the toolbar's row and which go into «Altro». «Altro» and «Salva» always
// stay (frames r07-c06-editor-dei-controlli-touch-p / -l: «Riduci» is in the card's head);
// «Ripristina la disposizione predefinita» and «Esci senza salvare» always live in «Altro»; the
// others leave, least needed first. The screens measure each tool's button and pass the widths in.

/** The tools the row can hold, in its order. */
export const TOOLS = ['undo', 'redo', 'add', 'size', 'opacity', 'behaviour', 'remove'] as const
/** The ones «Altro» always holds, after its separator (frames: Danger items). */
export const MENU_ONLY = ['reset', 'discard'] as const
export type RowTool = (typeof TOOLS)[number]
export type Tool = RowTool | (typeof MENU_ONLY)[number]

/** Into «Altro» in this order: the rare actions first, undo / redo last. */
const LEAVE_ORDER: readonly RowTool[] = [
  'remove',
  'behaviour',
  'opacity',
  'size',
  'add',
  'redo',
  'undo',
]

export interface ToolbarWidths {
  /** Each row tool's button, CSS pixels. */
  tools: Record<RowTool, number>
  /** «Altro» and «Salva». */
  more: number
  save: number
  /** Between two buttons. */
  gap: number
}

export interface ToolbarFit {
  /** In the row, in their order. */
  shown: RowTool[]
  /** In «Altro» (before MENU_ONLY), in the row's order. */
  more: RowTool[]
}

/** What fits in `available` CSS pixels (the row's width). */
export function fitToolbar(available: number, w: ToolbarWidths): ToolbarFit {
  const width = (tools: readonly RowTool[]) => {
    const buttons = [...tools.map(t => w.tools[t]), w.more, w.save]
    return buttons.reduce((sum, b) => sum + b, 0) + w.gap * (buttons.length - 1)
  }
  let shown: RowTool[] = [...TOOLS]
  if (width(shown) <= available) return { shown, more: [] }
  for (const leaving of LEAVE_ORDER) {
    shown = shown.filter(t => t !== leaving)
    if (width(shown) <= available) break
  }
  return { shown, more: TOOLS.filter(t => !shown.includes(t)) }
}

/** What the toolbar's tools act on, for whether each one can be used. */
export interface ToolState {
  canUndo: boolean
  canRedo: boolean
  /** A control or a screen is picked. */
  picked: boolean
  /** The picked element is a game screen: it can only be moved and resized. */
  screenPicked: boolean
  /** The picked control can be removed (not the menu). */
  canRemove: boolean
  /** Some of the console's controls are not on screen. */
  canAdd: boolean
}

/** The tools that act on the whole layout, whatever is picked. */
const LAYOUT_TOOLS: readonly Tool[] = ['undo', 'redo', 'add']

/** «Altro»'s items above its separator (#140, frames): the layout's tools that left the row, in
 * fixed places (a disabled one keeps its place, with its reason), then the picked element's that
 * left it, only those it can use (none while nothing is picked). MENU_ONLY follows the separator,
 * always. */
export function menuTools(more: readonly RowTool[], s: ToolState): RowTool[] {
  const layout = more.filter(t => LAYOUT_TOOLS.includes(t))
  const element = more.filter(t => !LAYOUT_TOOLS.includes(t))
  return [...layout, ...element.filter(t => !toolDisabled(t, s))]
}

/** Whether a tool is disabled: a game screen can only be moved and resized; with nothing picked
 * only the layout's tools act («Ripristina» and «Esci» wait for a save on its way, which the
 * toolbar adds). */
/** The tools a picked screen cannot use (a screen only moves and resizes). */
const SCREEN_LOCKED: readonly RowTool[] = ['opacity', 'behaviour', 'remove']

/** The row's tools that are off only because a screen is picked: those the reason under the row
 * («Gli schermi si possono solo spostare e ridimensionare.») is tied to. None with a control or
 * nothing picked, or when the row shows none of them (they are in «Altro», whose note says it). */
export const lockedForScreen = (shown: readonly RowTool[], screenPicked: boolean): RowTool[] =>
  screenPicked ? shown.filter(tool => SCREEN_LOCKED.includes(tool)) : []

export function toolDisabled(tool: Tool, s: ToolState): boolean {
  switch (tool) {
    case 'undo':
      return !s.canUndo
    case 'redo':
      return !s.canRedo
    case 'add':
      return !s.canAdd
    case 'size':
      return !s.picked
    case 'opacity':
    case 'behaviour':
      return !s.picked || s.screenPicked
    case 'remove':
      return !s.picked || !s.canRemove || s.screenPicked
    case 'reset':
    case 'discard':
      return false
  }
}
