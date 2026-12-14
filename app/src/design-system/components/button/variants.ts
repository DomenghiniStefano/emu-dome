import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// How strongly a button asks to be pressed, inside its decision context (a page, a section, a card,
// a dialog, a sheet, the quick menu, a banner, a row): Kit «Button», PATTERNS «Bottoni».
export const ButtonEmphasis = {
  // The dominant choice of the context, at most one: the accent's fill.
  High: 'high',
  // An important action that is not the dominant one; two Medium for equal choices: the veil.
  Medium: 'medium',
  // Accessory and repeated actions («…», a row's «Gioca», «Indietro», a form's «Annulla»): no fill.
  Low: 'low',
} as const
export type ButtonEmphasis = (typeof ButtonEmphasis)[keyof typeof ButtonEmphasis]

// What the action does, with any emphasis.
export const ButtonTone = {
  Neutral: 'neutral',
  // It throws something away. High·Danger always with `trash-2` and the verb.
  Danger: 'danger',
} as const
export type ButtonTone = (typeof ButtonTone)[keyof typeof ButtonTone]

// Heights per density: 28 · 32 · 40 desktop, 40 · 48 · 56 phone (a target of 48 at least), 56 · 72 ·
// 80 TV. The density comes from the ancestors (`touch:`, `tv:`), never from a prop.
export const ButtonSize = {
  Small: 'small',
  Medium: 'medium',
  Large: 'large',
} as const
export type ButtonSize = (typeof ButtonSize)[keyof typeof ButtonSize]

// What a Medium button stands on, where the veil is not the Kit's (the Scene needs none: its High
// is the plain one).
export const ButtonOn = {
  // A surface of the interface: the ground, a card, a sheet, the Scene.
  Surface: 'surface',
  // Over the game (the quick menu, a dialog over it): the ink veil, the game's tint through it.
  Game: 'game',
  // Over a cover or a picture (a tile's actions): the glass.
  Veil: 'veil',
} as const
export type ButtonOn = (typeof ButtonOn)[keyof typeof ButtonOn]

// A pill in every density. Hover only under a pointer (Tailwind's `hover:` is `@media (hover:
// hover)`) and never while unavailable; a press gives `scale-press`; unavailable is `aria-disabled`
// at `opacity-disabled`; busy keeps width and colour and takes no pointer. The focus ring is the
// design system's (`data-ring`, styles/focus.css).
export const buttonVariants = cva(
  'group/btn touch-target inline-flex flex-none cursor-pointer items-center justify-center rounded-full border-0 font-sans text-label whitespace-nowrap no-underline transition duration-fast ease-out select-none not-aria-disabled:active:scale-(--scale-press) aria-pressed:bg-surface-inverse aria-pressed:text-ink-inverse aria-disabled:cursor-not-allowed aria-disabled:opacity-disabled aria-busy:pointer-events-none aria-busy:cursor-progress touch:text-label-touch tv:text-label-tv',
  {
    variants: {
      emphasis: {
        [ButtonEmphasis.High]: '',
        [ButtonEmphasis.Medium]: 'aria-expanded:bg-tonal-hover aria-expanded:text-ink',
        [ButtonEmphasis.Low]:
          'bg-transparent aria-expanded:bg-tonal-hover aria-expanded:text-ink tv:nav-focus:bg-surface-bright',
      },
      tone: {
        [ButtonTone.Neutral]: '',
        [ButtonTone.Danger]: 'not-aria-disabled:hover:bg-danger-hover',
      },
      size: {
        [ButtonSize.Small]:
          'h-control-sm gap-1.5 px-3 touch:h-control-sm-touch touch:gap-2 touch:px-4 tv:h-control-sm-tv tv:gap-3 tv:px-6',
        [ButtonSize.Medium]:
          'h-control gap-1.5 px-4 touch:h-control-touch touch:gap-2 touch:px-5 tv:h-control-tv tv:gap-3 tv:px-8',
        [ButtonSize.Large]:
          'h-control-lg gap-1.5 px-5 touch:h-control-lg-touch touch:gap-2 touch:px-6 tv:h-control-lg-tv tv:gap-3 tv:px-10',
      },
      on: {
        [ButtonOn.Surface]: '',
        [ButtonOn.Game]: '',
        [ButtonOn.Veil]: '',
      },
      iconOnly: {
        true: 'aspect-square px-0 touch:px-0 tv:px-0',
        false: '',
      },
    },
    compoundVariants: [
      {
        emphasis: ButtonEmphasis.High,
        tone: ButtonTone.Neutral,
        class: 'bg-accent text-on-accent not-aria-disabled:hover:bg-accent-hover',
      },
      {
        emphasis: ButtonEmphasis.Medium,
        tone: ButtonTone.Neutral,
        class: 'text-ink',
      },
      {
        emphasis: ButtonEmphasis.Medium,
        tone: ButtonTone.Neutral,
        on: ButtonOn.Surface,
        class: 'bg-tonal not-aria-disabled:hover:bg-tonal-hover',
      },
      {
        emphasis: ButtonEmphasis.Low,
        tone: ButtonTone.Neutral,
        class: 'text-ink not-aria-disabled:hover:bg-tonal-hover',
      },
      // A Low icon alone is muted until hovered.
      {
        emphasis: ButtonEmphasis.Low,
        tone: ButtonTone.Neutral,
        iconOnly: true,
        class: 'text-ink-muted not-aria-disabled:hover:text-ink',
      },
      {
        emphasis: ButtonEmphasis.High,
        tone: ButtonTone.Danger,
        class: 'bg-danger-fill text-on-danger-fill',
      },
      {
        emphasis: ButtonEmphasis.Medium,
        tone: ButtonTone.Danger,
        class: 'bg-danger-container text-on-danger-container',
      },
      { emphasis: ButtonEmphasis.Low, tone: ButtonTone.Danger, class: 'text-danger' },
      {
        emphasis: ButtonEmphasis.Medium,
        tone: ButtonTone.Neutral,
        on: ButtonOn.Game,
        class: 'bg-tonal-game not-aria-disabled:hover:bg-tonal-game-hover',
      },
      {
        emphasis: ButtonEmphasis.Medium,
        tone: ButtonTone.Neutral,
        on: ButtonOn.Veil,
        class: 'glass',
      },
    ],
    defaultVariants: {
      emphasis: ButtonEmphasis.Medium,
      tone: ButtonTone.Neutral,
      size: ButtonSize.Medium,
      on: ButtonOn.Surface,
      iconOnly: false,
    },
  },
)
export type ButtonVariants = VariantProps<typeof buttonVariants>

/** The icon a Button draws: 16 · 20 · 24 by density, whatever its size. */
export const BUTTON_ICON = 'icon size-icon-sm touch:size-icon tv:size-icon-lg'

/** The wheel while it waits, centred over the hidden label, in the colour of the text it hides. */
export function spinnerClass(emphasis: ButtonEmphasis, tone: ButtonTone): string {
  const colour =
    tone === ButtonTone.Danger
      ? 'text-danger'
      : emphasis === ButtonEmphasis.High
        ? 'text-on-accent'
        : 'text-ink'
  return `${BUTTON_ICON} absolute inset-0 m-auto animate-spin ${colour}`
}
