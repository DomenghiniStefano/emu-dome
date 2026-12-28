// The search's results as the design system's CommandPalette draws them (frames r13-x01, r13-x02,
// r06-x01): one PaletteItem per result, its group, its line (where it lives, or why it cannot be
// chosen here, X05), a setting's value, an action's icon and keys; the near misses of a search
// that found nothing in «Forse cercavi». Pure.
import type { Component } from 'vue'
import {
  ArrowDownUp,
  Camera,
  ChevronLeft,
  ChevronRight,
  FastForward,
  FolderOpen,
  Gamepad2,
  Gauge,
  Keyboard,
  Laptop,
  Maximize,
  Menu,
  Mic,
  Pause,
  Rewind,
  Rows2,
  Save,
  Settings2,
  Snail,
} from '@lucide/vue'
import { PaletteGroup, type PaletteItem } from '@/design-system/components/command-palette'
import type { KeyAction } from '@/lib/keyboard'
import type { SearchItem } from './useSearchSources'

/** One icon per action; a new shortcut in Rust fails the typecheck here until it has one. */
const ACTION_ICONS: Record<KeyAction, Component> = {
  menu: Menu,
  save: Save,
  load: FolderOpen,
  next_slot: ChevronRight,
  prev_slot: ChevronLeft,
  ff_hold: FastForward,
  ff_toggle: FastForward,
  slow: Snail,
  rewind: Rewind,
  pause: Pause,
  screenshot: Camera,
  fps: Gauge,
  swap: ArrowDownUp,
  layout: Rows2,
  lid: Laptop,
  mic: Mic,
  fullscreen: Maximize,
  keytable: Keyboard,
  inputdisplay: Gamepad2,
}

/** A result's id, the same for the same thing on every search. */
export function itemId(item: SearchItem): string {
  switch (item.kind) {
    case 'action':
      return `action:${item.id}`
    case 'setting':
      return `setting:${item.entry.key}`
    case 'game':
      return `game:${item.game.id}`
  }
}

const GROUP = {
  action: PaletteGroup.Actions,
  setting: PaletteGroup.Settings,
  game: PaletteGroup.Games,
} as const

/** `item` as the palette draws it; `suggestion`: in «Forse cercavi». A game has no icon: its
 * cover comes through the palette's `lead` slot. */
export function paletteItem(item: SearchItem, suggestion = false): PaletteItem {
  // Only an action can be unavailable.
  const reason = item.kind === 'action' ? item.reason : null
  const sub = item.kind === 'action' ? reason : item.where
  return {
    id: itemId(item),
    group: suggestion ? PaletteGroup.Suggestions : GROUP[item.kind],
    title: item.name,
    sub: sub || undefined,
    value: item.kind === 'setting' && item.value !== '' ? item.value : undefined,
    keys: item.kind === 'action' && item.keys.length ? item.keys : undefined,
    icon:
      item.kind === 'action'
        ? ACTION_ICONS[item.id]
        : item.kind === 'setting'
          ? Settings2
          : undefined,
    disabled: reason !== null,
  }
}
