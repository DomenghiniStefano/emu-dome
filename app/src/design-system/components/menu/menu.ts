// What a Menu's items need from the Menu around them: choosing one closes the Menu, and the item's
// `select` runs once the Menu has closed and the focus is back on its «…», so a Dialog it opens
// («Elimina i salvataggi…») takes the focus and gives it back to the «…».
import type { InjectionKey } from 'vue'

export const MenuKey: InjectionKey<{ choose: (run: () => void) => void }> = Symbol('menu')
