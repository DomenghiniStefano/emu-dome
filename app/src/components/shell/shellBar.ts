// What the shell's top bar holds (package DS.md §4 «AppShell», Ridisegno 2 · 05), pure:
// - a game's details: the «Libreria» pill alone, no search;
// - the phone: the page's action (a Menu, the Library's «Aggiungi giochi», or a button, Saves'
//   «Importa un salvataggio…»), on an inner page too, at the AppBar's end; then the lens, on the
//   Library's root only (Impostazioni has its own field, Notifiche and inner pages have none);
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
  library: boolean
  action: 'menu' | 'button' | null
}): BarParts {
  const page = o.touch && !o.details
  return {
    pill: o.details,
    menu: page && o.action === 'menu',
    action: page && o.action === 'button',
    lens: page && o.library && !o.inner,
    field: !o.touch && !o.details,
  }
}
