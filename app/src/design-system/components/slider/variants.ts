// A Slider (bundle.css `.ed-slider`), one shape: the track and the value at its right, 12 apart;
// unavailable at `opacity-disabled`.
export const SLIDER = 'flex min-w-0 items-center gap-3 font-sans'
export const SLIDER_DISABLED = 'opacity-disabled'

// The area the thumb moves in: as tall as the thumb, inset by half of it at each end, so at 0 and
// 100 % the thumb stays in its area and falls on the marks.
export const SLIDER_ROOT =
  'relative mx-slider-inset h-slider-thumb min-w-slider-min flex-1 cursor-pointer touch-none select-none data-disabled:cursor-not-allowed touch:mx-slider-inset-touch touch:h-slider-thumb-touch tv:mx-slider-inset-tv tv:h-slider-thumb-tv'

// The track (`tonal-hover`, a pill) and the part up to the value (`ink`: the chosen value is clear,
// never the accent), centred on the thumb's line.
export const SLIDER_TRACK =
  'absolute inset-x-0 top-1/2 h-slider-track -translate-y-1/2 rounded-full bg-tonal-hover touch:h-slider-track-touch tv:h-slider-track-tv'
export const SLIDER_RANGE = 'absolute h-full rounded-full bg-ink'

// A step's marks, from end to end of the track, `outline`; the thumb stops only on them.
export const SLIDER_TICKS =
  'pointer-events-none absolute -inset-x-px top-1/2 flex -translate-y-1/2 justify-between'
export const SLIDER_TICK =
  'h-slider-tick w-0.5 rounded-xs bg-outline touch:h-slider-tick-touch tv:h-slider-tick-tv'

// The thumb: `knob`, round, raised (`shadow-knob`: in Chiaro with an `outline` edge too, so white on
// white reaches 3 : 1); on the phone a target of 48. The ring around it.
export const SLIDER_THUMB =
  'block size-slider-thumb cursor-grab rounded-full bg-knob shadow-knob touch-target data-disabled:cursor-not-allowed touch:size-slider-thumb-touch tv:size-slider-thumb-tv'

// The value, always in view: the label's size, tabular figures, at least five figures wide.
export const SLIDER_VALUE =
  'min-w-slider-value flex-none text-right text-label text-ink tabular-nums touch:text-label-touch tv:text-label-tv'
