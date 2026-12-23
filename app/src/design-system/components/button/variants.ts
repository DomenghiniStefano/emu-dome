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

// A pill in every density. Hover only under a pointer and outside the touch density
// (`pointer-hover:`), never while unavailable or pressed; a press gives `scale-press`, and it and
// the transitions only where movement is allowed (`motion-ok:`). Unavailable is `aria-disabled` at
// `opacity-disabled`; busy keeps width and colour and takes no pointer. A Medium takes its veil
// from its container (`data-surface`, lib/surface.ts). The focus ring is the design system's
// (`data-ring`, styles/focus.css).
export const buttonVariants = cva(
  'group/btn touch-target relative inline-flex flex-none cursor-pointer items-center justify-center gap-(--d-gap) rounded-full border-0 font-sans text-(length:--d-label-fs) leading-(--d-label-lh) font-medium whitespace-nowrap no-underline select-none motion-ok:transition-button motion-ok:not-aria-disabled:active:scale-(--scale-press) aria-pressed:bg-surface-inverse aria-pressed:text-ink-inverse aria-disabled:cursor-not-allowed aria-disabled:opacity-disabled aria-busy:pointer-events-none aria-busy:cursor-progress',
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
        [ButtonTone.Danger]: '',
      },
      size: {
        [ButtonSize.Small]: 'h-(--d-ctl-sm) px-(--d-pad-x-sm)',
        [ButtonSize.Medium]: 'h-(--d-ctl) px-(--d-pad-x)',
        [ButtonSize.Large]: 'h-(--d-ctl-lg) px-(--d-pad-x-lg)',
      },
      iconOnly: {
        true: 'aspect-square px-0',
        false: '',
      },
      // The whole width of its container: the phone's large High.
      block: {
        true: 'flex w-full',
        false: '',
      },
      // Narrower than its words when its container is: a `truncate` span in the slot cuts them
      // (a chosen file's name on a settings row, Screens r11 «Effetti schermo» -p).
      shrink: {
        true: 'max-w-full min-w-0 flex-initial',
        false: '',
      },
    },
    compoundVariants: [
      {
        emphasis: ButtonEmphasis.High,
        tone: ButtonTone.Neutral,
        class:
          'bg-accent text-on-accent not-aria-disabled:not-aria-pressed:pointer-hover:bg-accent-hover',
      },
      // The veil by container: an overlay's ink veil, the continue card's, the hero's plain
      // tonal, a cover tile's glass.
      {
        emphasis: ButtonEmphasis.Medium,
        tone: ButtonTone.Neutral,
        class:
          'bg-tonal text-ink not-aria-disabled:not-aria-pressed:pointer-hover:bg-tonal-hover in-data-[surface=overlay]:bg-veil in-data-[surface=overlay]:not-aria-disabled:not-aria-pressed:pointer-hover:bg-veil-hover in-data-[surface=continue]:bg-veil-continue in-data-[surface=hero]:bg-tonal in-data-[surface=cover-tile]:glass',
      },
      {
        emphasis: ButtonEmphasis.Low,
        tone: ButtonTone.Neutral,
        class: 'text-ink not-aria-disabled:not-aria-pressed:pointer-hover:bg-tonal-hover',
      },
      // A Low icon alone is muted until hovered; in TV it is read from the sofa, at full ink.
      {
        emphasis: ButtonEmphasis.Low,
        tone: ButtonTone.Neutral,
        iconOnly: true,
        class:
          'text-ink-muted not-aria-disabled:not-aria-pressed:pointer-hover:text-ink tv:text-ink',
      },
      // High·Danger darkens its fill under the pointer, as High does.
      {
        emphasis: ButtonEmphasis.High,
        tone: ButtonTone.Danger,
        class:
          'bg-danger-fill text-on-danger-fill not-aria-disabled:not-aria-pressed:pointer-hover:bg-danger-fill-hover',
      },
      // Medium and Low Danger: the danger container over the hover veil, the text at ink.
      {
        emphasis: ButtonEmphasis.Medium,
        tone: ButtonTone.Danger,
        class:
          'bg-danger-container text-on-danger-container not-aria-disabled:not-aria-pressed:pointer-hover:bg-danger-hover not-aria-disabled:not-aria-pressed:pointer-hover:text-ink',
      },
      {
        emphasis: ButtonEmphasis.Low,
        tone: ButtonTone.Danger,
        class:
          'text-danger not-aria-disabled:not-aria-pressed:pointer-hover:bg-danger-hover not-aria-disabled:not-aria-pressed:pointer-hover:text-ink',
      },
      // Ridisegno 09: a Medium in the game's details head goes back to `surface-raised` on the
      // phone and in Nero (bundle.css 942, `[data-density="touch"] .ed-hero .ed-btn--medium,
      // [data-theme="black"] .ed-hero .ed-btn--medium`; README «La Scena»).
      {
        emphasis: ButtonEmphasis.Medium,
        tone: ButtonTone.Neutral,
        class:
          'touch:in-data-[surface=hero]:bg-(--surface-raised) in-data-[theme=black]:in-data-[surface=hero]:bg-(--surface-raised)',
      },
    ],
    defaultVariants: {
      emphasis: ButtonEmphasis.Medium,
      tone: ButtonTone.Neutral,
      size: ButtonSize.Medium,
      iconOnly: false,
      block: false,
    },
  },
)
export type ButtonVariants = VariantProps<typeof buttonVariants>

/** The icon a Button draws: 16 · 20 · 24 by density, whatever its size. */
export const BUTTON_ICON = 'icon size-(--d-icon)'

/** The words of the slot (and a Kbd after them), spaced as the button's own children. */
export const BUTTON_LABEL = 'inline-flex items-center gap-(--d-gap)'

/** The wheel while it waits, centred over the hidden label, in the button's text colour. */
export const BUTTON_SPINNER = 'absolute inset-0 m-auto animate-spin stroke-2'
