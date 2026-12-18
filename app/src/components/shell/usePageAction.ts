// The phone's page action (Kit «AppShell»: the top bar holds at most one page action, an icon
// Button, before the lens): a section names it while it shows (Saves' «Importa un salvataggio…»,
// r08-v01-p), the shell draws it. Outside the shell (the Kit page, a test) nobody draws it.
import { inject, onScopeDispose, provide, ref, watchEffect, type Component, type Ref } from 'vue'

export interface PageAction {
  icon: Component
  label: string
  run: () => void
}

/** Ridisegno 15: an action that opens a Menu (the Library's «Aggiungi giochi»): the shell draws
 * the section's component, the Menu with its own icon trigger, given `bar`. */
export interface PageMenu {
  menu: Component
}

const PAGE_ACTION = Symbol('pageAction')

/** AppShell: the action the section on screen names, null with none. */
export function providePageAction(): Ref<PageAction | PageMenu | null> {
  const action = ref<PageAction | PageMenu | null>(null)
  provide(PAGE_ACTION, action)
  return action
}

/** A section: its action while `get` returns one; gone with the section. */
export function usePageAction(get: () => PageAction | PageMenu | null) {
  const action = inject<Ref<PageAction | PageMenu | null> | null>(PAGE_ACTION, null)
  if (!action) return
  watchEffect(() => (action.value = get()))
  onScopeDispose(() => (action.value = null))
}
