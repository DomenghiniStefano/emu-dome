import { DONE, ED_ONB, ON, SETUP_PAGE, ShowScene } from './variants'
import type { OnbForm, OnbScene, OnbWords } from './variants'

const escape = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)

/** A generated scene with its placeholders filled: the words (escaped), the covers (a picture
 * missing: its `<img>` goes, the cartridge keeps its colour), the splash's id. */
export function fillScene(
  markup: string,
  fill: { words?: Partial<OnbWords>; covers?: readonly string[]; id?: string } = {},
): string {
  return markup
    .replace(/<img[^>]*src="\{\{cover:(\d+)\}\}"[^>]*>/g, (img, n: string) => {
      const src = fill.covers?.[Number(n)]
      // Replaced by a function, so a `$&` or `$'` in the address is kept as written.
      return src ? img.replace(`{{cover:${n}}}`, () => escape(src)) : ''
    })
    .replace(/\{\{id\}\}/g, () => escape(fill.id ?? ''))
    .replace(/\{\{(\w+)\}\}/g, (_, k: string) => escape(fill.words?.[k as keyof OnbWords] ?? ''))
}

export const isShow = (s: OnbScene): s is ShowScene =>
  (Object.values(ShowScene) as string[]).includes(s)

/** The root's classes: `ed-onb ed-onb--<form> ed-onb--show|setup` (+ `cs-pag cs-pag--<page>`). */
export function onbClass(form: OnbForm, scene: OnbScene): string[] {
  if (isShow(scene)) return [ED_ONB, `ed-onb--${form}`, 'ed-onb--show']
  return [ED_ONB, `ed-onb--${form}`, 'ed-onb--setup', 'cs-pag', `cs-pag--${SETUP_PAGE[scene]}`]
}

/** Each progress mark's class: the presentation's dots light only the current one; the setup's
 * segments mark the passed ones done (all of them past the last step, «Tutto pronto»). */
export function marks(show: boolean, step: number, steps: number): (string | undefined)[] {
  return Array.from({ length: steps }, (_, i) =>
    i + 1 === step ? ON : !show && i + 1 < step ? DONE : undefined,
  )
}
