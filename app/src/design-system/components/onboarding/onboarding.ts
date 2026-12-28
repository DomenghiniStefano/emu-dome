import { DONE, ED_ONB, ON, OnbForm, SETUP_PAGE, ShowScene } from './variants'
import type { OnbScene, OnbWords, SetupScene } from './variants'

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

/** The phone's setup scene height per scene, px, as the package's frames set it to fill what the
 * text leaves (a01-120 … a01-152's `--ed-onb-h`); the others keep onboarding.css's 204. */
export const SETUP_SCENE_H: Partial<Record<SetupScene, number>> = {
  empty: 472,
  search: 400,
  found: 248,
  none: 398,
  padWaiting: 470,
  ready: 504,
  readyNoGames: 462,
}

/** The setup scenes the package draws for no phone on its side and that are taller than its
 * window: there they keep the phone drawing's height, anchored at the window's foot
 * (onboarding.css). */
const LANDSCAPE_FROM_PHONE: readonly OnbScene[] = [
  'empty',
  'none',
  'padWaiting',
  'ready',
  'readyNoGames',
]

/** The scene's `--ed-onb-h`: the one given, else on the phone's setup the package's per scene, and
 * on its side the same for the phone drawings that must be anchored. */
export function onbSceneHeight(form: OnbForm, scene: OnbScene, given?: number): number | undefined {
  if (given !== undefined) return given
  if (isShow(scene)) return undefined
  if (form === OnbForm.Desktop) return undefined
  if (form === OnbForm.Landscape && !LANDSCAPE_FROM_PHONE.includes(scene)) return undefined
  return SETUP_SCENE_H[scene]
}
