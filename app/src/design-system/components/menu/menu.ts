// What a Menu's items need from the Menu around them when it is the body of a Dialog (the phone's
// sheet, the TV panel): closing it once an item is chosen.
import type { InjectionKey } from 'vue'

export const MenuSheetKey: InjectionKey<{ close: () => void }> = Symbol('menu-sheet')
