// The icon on a settings row's own button (Trello #104, the owner 2026-11-22: chosen by the kind of
// the row, not by its key): a layout opens its editor (Screens r11 «Apri l’editor», the pencil), a
// file row a picker, an action row does what its words say. A binding list leads to «Controller e
// tastiera» as a `--jump` row (rowJumps.ts), with the ListItem's own arrow. Kinds with a control of
// their own (a switch, a list, a slider…) have no such button, so no icon.
import type { Component } from 'vue'
import { ArrowRight, File as FileIcon, Pencil } from '@lucide/vue'
import type { SettingKind } from '@/emu'

const ICONS: Partial<Record<SettingKind['type'], Component>> = {
  screenLayout: Pencil,
  touchLayout: Pencil,
  file: FileIcon,
  action: ArrowRight,
}

/** The icon of the button a row of this kind shows, if it shows one. */
export function rowActionIcon(kind: SettingKind): Component | undefined {
  return ICONS[kind.type]
}
