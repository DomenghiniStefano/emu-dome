// The icon on a settings row's own button (Trello #104, the owner 2026-11-22: chosen by the kind of
// the row, not by its key, but for the actions r11 «Informazioni» draws otherwise): a layout opens
// its editor (Screens r11 «Apri l’editor», the pencil), a file row a picker,
// an action row does what its words say. A binding list leads to «Controller e tastiera» as a
// `--jump` row (rowJumps.ts), with the ListItem's own arrow. Kinds with a control of their own (a
// switch, a list, a slider…) have no such button, so no icon.
import type { Component } from 'vue'
import { ArrowRight, File as FileIcon, Pencil, RefreshCw, Upload } from '@lucide/vue'
import type { SettingKey, SettingKind } from '@/emu'

const ICONS: Partial<Record<SettingKind['type'], Component>> = {
  screenLayout: Pencil,
  touchLayout: Pencil,
  file: FileIcon,
  action: ArrowRight,
}

/** The actions of «Informazioni», as r11 draws them: their own icon, or none («Mostra»). */
const OWN = new Map<SettingKey, Component | undefined>([
  ['about.upd', RefreshCw],
  ['about.log', Upload],
  ['about.news', undefined],
  ['about.lic', undefined],
])

/** The icon of the button a row shows, if it shows one. */
export function rowActionIcon(kind: SettingKind, key: SettingKey): Component | undefined {
  return OWN.has(key) ? OWN.get(key) : ICONS[kind.type]
}
