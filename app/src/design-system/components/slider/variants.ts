// A Slider (bundle.css `.ed-slider`), one shape: the track and the value at its right, 12 apart;
// unavailable at `opacity-disabled`.
export const SLIDER = 'flex min-w-0 items-center gap-3 font-sans'
export const SLIDER_DISABLED = 'opacity-disabled'

// The area the thumb moves in: as tall as the thumb, inset by half of it at each end, so at 0 and
// 100 % the thumb stays in its area and falls on the marks.
export const SLIDER_ROOT =
  'relative mx-(--d-slider-inset) h-(--d-thumb) min-w-slider-min flex-1 cursor-pointer touch-none select-none data-disabled:cursor-not-allowed'

// The track (`tonal-hover`, a pill) and the part up to the value (`ink`: the chosen value is clear,
// never the accent), centred on the thumb's line.
export const SLIDER_TRACK =
  'absolute inset-x-0 top-1/2 h-(--d-track) -translate-y-1/2 rounded-full bg-tonal-hover'
export const SLIDER_RANGE = 'absolute h-full rounded-full bg-ink'

// A step's marks, from end to end of the track, `outline`; the thumb stops only on them.
export const SLIDER_TICKS =
  'pointer-events-none absolute -inset-x-px top-1/2 flex -translate-y-1/2 justify-between'
export const SLIDER_TICK = 'h-(--d-slider-tick) w-0.5 rounded-xs bg-outline'

// The thumb: `knob`, round, raised (`shadow-knob`: in Chiaro with an `outline` edge too, so white on
// white reaches 3 : 1); on the phone a target of 48. The ring around it.
export const SLIDER_THUMB =
  'block size-(--d-thumb) cursor-grab rounded-full bg-knob shadow-knob touch-target data-disabled:cursor-not-allowed'

// The value, always in view: the label's size, tabular figures, at least five figures wide.
export const SLIDER_VALUE =
  'min-w-slider-value flex-none text-right text-(length:--d-label-fs) leading-(--d-label-lh) font-medium text-ink tabular-nums'

// Ridisegno 2 · 03: SpeedSlider (`ed-speed`, DS.md «SpeedSlider», bundle.css additions `.ed-speed*`).
export const SPEED = 'flex min-w-0 flex-col gap-0.5 font-sans text-ink tv:gap-1'
// The head on one line: «Velocità · 1× Normale»; the range's «Lento 0,5×» and «Veloce 4×».
// With large text (`data-text="large"` on an ancestor) the head wraps.
export const SPEED_HEAD =
  'flex min-w-0 items-baseline justify-between gap-3 in-data-[text=large]:flex-wrap'
export const SPEED_NOW = 'flex min-w-0 items-baseline gap-2 tabular-nums'
export const SPEED_LABEL =
  'mr-1 text-(length:--d-label-fs) leading-(--d-label-lh) font-medium text-ink-muted'
export const SPEED_VALUE =
  'text-(length:--d-subhead-fs) leading-(--d-subhead-lh) font-semibold text-ink'
export const SPEED_MODE =
  'text-(length:--d-label-fs) leading-(--d-label-lh) font-medium text-ink-muted'
// The band a press lands on (28 · 48 · 72), inset by half the thumb, reaching past its line; a
// press anywhere on it goes to the nearest stop.
export const SPEED_TRACK =
  'relative mx-(--d-speed-inset) my-(--d-speed-track-my) h-(--d-speed-hit) cursor-pointer touch-none select-none'
export const SPEED_RAIL =
  'absolute inset-x-0 top-1/2 h-(--d-track) -translate-y-1/2 rounded-full bg-tonal-hover'
// From 1× to the knob (one knob), from Lento to Veloce (the range).
export const SPEED_FILL =
  'absolute top-1/2 h-(--d-track) -translate-y-1/2 rounded-full bg-surface-inverse left-[min(50%,var(--pos))] w-[max(calc(var(--pos)-50%),calc(50%-var(--pos)))] in-data-range:left-(--slow) in-data-range:w-[calc(var(--fast)-var(--slow))]'
// A mark per stop (`outline`), 1×'s wider and longer in `ink-muted`.
export const SPEED_TICKS = 'pointer-events-none absolute inset-0'
export const SPEED_TICK =
  'absolute top-1/2 h-(--d-speed-tick) w-0.5 -translate-1/2 rounded-xs bg-outline data-one:h-(--d-speed-tick-one) data-one:w-1 data-one:bg-ink-muted'
// The knob: `knob`, raised (in Chiaro with its edge), moving with the standard curve; the ring
// around it.
export const SPEED_THUMB =
  'absolute top-1/2 size-(--d-speed-thumb) -translate-1/2 cursor-grab rounded-full bg-knob shadow-speed-knob motion-ok:transition-[left] motion-ok:duration-(--dur-1) motion-ok:ease-standard'
// The scale under the band: each stop's name under its mark, the ends flush with the knob's
// edge, 1× and the chosen ones in `ink` (the chosen at 600); with large text only the ends and 1×
// (`data-keep`).
export const SPEED_SCALE = 'relative mx-(--d-speed-inset) h-(--d-caption-lh)'
export const SPEED_STOP =
  'absolute top-0 -translate-x-1/2 text-(length:--d-caption-fs) leading-(--d-caption-lh) whitespace-nowrap text-ink-muted tabular-nums first:left-[calc(var(--d-speed-inset)*-1)] first:translate-x-0 last:right-[calc(var(--d-speed-inset)*-1)] last:left-auto last:translate-x-0 data-one:text-ink data-on:font-semibold data-on:text-ink in-data-[text=large]:not-data-keep:hidden'
