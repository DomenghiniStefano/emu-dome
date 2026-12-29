// The look of the scenes that open and close a game: G14 (GameScene.vue), the package's
// `ed-hero--center` over the whole window, and G01's layer (GameOpen), both on the `scene` layer
// (between the overlays and the dialogs).
import { cn } from '@/design-system/lib/cn'
import { HeroForm, heroVariants } from '@/design-system/components/details-hero/variants'

export const SCENE = cn(heroVariants({ form: HeroForm.Center }), 'fixed inset-0 z-scene')
/** G14 under the name: the state (a Progress), centred (a04-015: 320 · 360 wide, the bar 296 ·
 * 320). */
export const SCENE_COLUMN = 'flex w-(--d-start-w) max-w-full flex-col items-center gap-4'
export const SCENE_BAR = 'w-(--d-start-bar-w) max-w-full'
/** G01's scene (GameOpen, its own `ed-launch` placed absolute) over the whole window, on the
 * `scene` layer. */
export const LAUNCH_LAYER = 'fixed inset-0 z-scene'
/** A wait in G01's foot (CloudPull, CloudLaunchWait): its Progress and buttons in one nav scope,
 * as the foot lays them (`data-launch-wait`: game-open.css sizes the Progress as the foot's). */
export const LAUNCH_WAIT = 'flex w-full flex-col items-center gap-4'
/** Two actions of a wait side by side, wrapping on a narrow phone (no frame: CloudLaunchWait). */
export const SCENE_ACTIONS = 'flex flex-wrap justify-center gap-2'
/** The scenes' live region: always in the page, read by a screen reader only. */
export const SCENE_STATUS = 'sr-only'

/** A quiet action in a flow Dialog's body (E11 «Copia i dettagli…», E04 «Apri la cartella»): at its
 * own width, not the body's (the frame's `display: flex` row). */
export const DIALOG_BODY_ACTION = 'flex'

/** The haze's colours: the game's colour on all three spots; none, the design's fallback spots. */
export function sceneHaze(colour: string | null): Record<string, string> {
  return colour ? { '--cover-1': colour, '--cover-2': colour, '--cover-3': colour } : {}
}
