// What the shell's top bar holds (package DS.md §4 «AppShell», Ridisegno 2 · 05), pure:
// - a game's details: the «Libreria» pill alone, no search;
// - the phone: the page's action (a Menu, the Library's «Aggiungi giochi», or a button, Saves'
//   «Importa un salvataggio…»), on an inner page too, at the AppBar's end; then the lens, at the
//   roots only (an inner page has none), and not at Notifiche's (a13-006, a13-012: its head holds
//   ✓✓ and «…», Ridisegno 2 · 14);
// - the desktop: the search field (Ctrl K).

export interface BarParts {
  pill: boolean
  menu: boolean
  action: boolean
  lens: boolean
  field: boolean
}

export function barParts(o: {
  touch: boolean
  details: boolean
  inner: boolean
  action: 'menu' | 'button' | null
  /** The phone's Notifiche root. */
  notices?: boolean
}): BarParts {
  const page = o.touch && !o.details
  return {
    pill: o.details,
    menu: page && o.action === 'menu',
    action: page && o.action === 'button',
    lens: page && !o.inner && !o.notices,
    field: !o.touch && !o.details,
  }
}
