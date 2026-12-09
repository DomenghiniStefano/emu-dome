// The in-game toolbar's tools (#245): the one list, in the order the bar shows them and the
// settings' options (`pad.tbtools`, held to the catalogue by a test). A new tool is one more entry
// here, one more option in Rust's catalogue and its words in the message files. Each tool names its
// keyboard shortcut by action; the key itself is read from `KEYBOARD_SHORTCUTS`, never typed here.
// Pure: what each tool does is useToolbarTools'.
import type { Component } from 'vue'
import {
  Archive,
  ArrowDownUp,
  Camera,
  ChevronLeft,
  ChevronRight,
  FastForward,
  Gamepad2,
  Gauge,
  Keyboard,
  Laptop,
  LayoutPanelTop,
  Maximize,
  Menu,
  Pause,
  RefreshCw,
  Rewind,
  RotateCcw,
  Save,
  VolumeX,
} from '@lucide/vue'
import type { MessageKey } from '@/i18n/typed'
import { KEYBOARD_SHORTCUTS, type KeyAction } from '@/lib/keyboard'

export const ToolId = {
  KeyTable: 'keytable',
  InputDisplay: 'inputdisplay',
  Pause: 'pause',
  Save: 'save',
  Load: 'load',
  Slots: 'slots',
  Screenshot: 'screenshot',
  Mute: 'mute',
  FastForward: 'ff',
  Speed: 'speed',
  Fullscreen: 'fullscreen',
  Menu: 'menu',
  Rewind: 'rewind',
  PrevSlot: 'prev_slot',
  NextSlot: 'next_slot',
  Restart: 'restart',
  SwapScreens: 'swap',
  Layout: 'layout',
  Lid: 'lid',
} as const
export type ToolId = (typeof ToolId)[keyof typeof ToolId]

/** What a tool needs of the game: two screens (DS, 3DS) or rewind turned on (`speed.rew`). */
export type Needs = 'dualScreen' | 'rewind'

export interface ToolDef {
  id: ToolId
  icon: Component
  label: MessageKey
  /** The action whose keyboard shortcut it shows; none: a tool with no key. */
  key: KeyAction | null
  needs?: Needs
}

export const TOOLS: readonly ToolDef[] = [
  { id: ToolId.KeyTable, icon: Keyboard, label: 'toolbar.keytable', key: 'keytable' },
  { id: ToolId.InputDisplay, icon: Gamepad2, label: 'toolbar.inputdisplay', key: 'inputdisplay' },
  { id: ToolId.Pause, icon: Pause, label: 'toolbar.pause', key: null },
  { id: ToolId.Save, icon: Save, label: 'toolbar.save', key: 'save' },
  { id: ToolId.Load, icon: RotateCcw, label: 'toolbar.load', key: 'load' },
  { id: ToolId.Slots, icon: Archive, label: 'toolbar.slots', key: null },
  { id: ToolId.Screenshot, icon: Camera, label: 'toolbar.screenshot', key: 'screenshot' },
  { id: ToolId.Mute, icon: VolumeX, label: 'toolbar.mute', key: null },
  { id: ToolId.FastForward, icon: FastForward, label: 'toolbar.ff', key: null },
  { id: ToolId.Speed, icon: Gauge, label: 'toolbar.speed', key: null },
  { id: ToolId.Fullscreen, icon: Maximize, label: 'toolbar.fullscreen', key: 'fullscreen' },
  { id: ToolId.Menu, icon: Menu, label: 'toolbar.quickMenu', key: 'menu' },
  { id: ToolId.Rewind, icon: Rewind, label: 'toolbar.rewind', key: 'rewind', needs: 'rewind' },
  { id: ToolId.PrevSlot, icon: ChevronLeft, label: 'toolbar.prevSlot', key: 'prev_slot' },
  { id: ToolId.NextSlot, icon: ChevronRight, label: 'toolbar.nextSlot', key: 'next_slot' },
  { id: ToolId.Restart, icon: RefreshCw, label: 'toolbar.restart', key: null },
  {
    id: ToolId.SwapScreens,
    icon: ArrowDownUp,
    label: 'toolbar.swap',
    key: 'swap',
    needs: 'dualScreen',
  },
  {
    id: ToolId.Layout,
    icon: LayoutPanelTop,
    label: 'toolbar.layout',
    key: 'layout',
    needs: 'dualScreen',
  },
  { id: ToolId.Lid, icon: Laptop, label: 'toolbar.lid', key: 'lid', needs: 'dualScreen' },
]

export const TOOL_IDS: readonly ToolId[] = TOOLS.map(t => t.id)
const isTool = (v: unknown): v is ToolId => TOOL_IDS.includes(v as ToolId)

/** `KeyboardEvent.code` of the working shortcut of an action, if it has one. */
export function shortcutCode(action: KeyAction | null): string | null {
  if (action === null) return null
  return KEYBOARD_SHORTCUTS.find(k => k.action === action && k.status !== 'later')?.code ?? null
}

export interface ToolContext {
  dualScreen: boolean
  rewind: boolean
}

/** The tools this game can use: a console or a setting that has no use for one leaves it out. */
export function availableTools(c: ToolContext): ToolDef[] {
  return TOOLS.filter(t => {
    if (t.needs === 'dualScreen') return c.dualScreen
    if (t.needs === 'rewind') return c.rewind
    return true
  })
}

/** The pinned tools from `pad.tbtools`' value: the known ones, once each, in the bar's order. */
export function pinnedFrom(value: unknown, fallback: readonly ToolId[]): ToolId[] {
  if (!Array.isArray(value)) return [...fallback]
  const wanted = new Set(value.filter(isTool))
  return TOOL_IDS.filter(id => wanted.has(id))
}

/** `pins` with `id` pinned or not, in the bar's order. */
export function withPinned(pins: readonly ToolId[], id: ToolId, on: boolean): ToolId[] {
  const next = new Set(pins)
  if (on) next.add(id)
  else next.delete(id)
  return TOOL_IDS.filter(t => next.has(t))
}

/** The bar's tools and «Altro»'s: what is pinned, and whatever is not (always), each in order. */
export function splitTools<T extends { id: ToolId }>(
  available: readonly T[],
  pins: readonly ToolId[],
): { bar: T[]; more: T[] } {
  return {
    bar: available.filter(t => pins.includes(t.id)),
    more: available.filter(t => !pins.includes(t.id)),
  }
}
