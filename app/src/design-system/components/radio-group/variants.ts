// The options in a column, no gap: each row is as tall as a control.
export const RADIO_GROUP = 'flex flex-col'

// The circle (bundle.css `.ed-radio`), its dot `ink-inverse`, 6 · 8 · 12, growing in when chosen.
export const RADIO_CIRCLE = 'grid place-items-center rounded-full'
export const RADIO_DOT =
  'size-choice-dot dot-hidden rounded-full bg-ink-inverse group-data-[state=on]/choice:scale-none motion-ok:transition-[scale] motion-ok:duration-fast motion-ok:ease-out touch:size-choice-dot-touch tv:size-choice-dot-tv'
