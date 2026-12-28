<script setup lang="ts">
// Ridisegno 2 · 03: the game's speed on eight stops (DS.md «SpeedSlider», `ed-speed`): the stops
// below 1× (`slowStops`, «0,25× · 0,5× · 0,75×»), 1× (`normal`) in the middle, the stops above it
// (`fastStops`, «2× · 3× · 4× · Massima», the last named «Max» on the scale); all from the setting's
// options, given by the screen. A mark per stop, the fill from 1×.
//
// - One knob (`v-model`): the speed of the moment, not saved by the slider: the head «Velocità · 1×
//   Normale», `aria-valuetext` «1×, Normale» («Massima» at the last stop).
// - `range` (`ed-speed--range`, `v-model:slow` and `v-model:fast`): Lento and Veloce in the Settings,
//   two `role="slider"` («Velocità di Lento», «Velocità di Veloce»), each on its side of 1×, the fill
//   between them; the scale's chosen stops in `ink`.
// - A press anywhere on the band (28 · 48 · 72 tall) goes to the nearest stop (in the range, the
//   knob of that side) and follows the drag; ← → and Home / End step the focused knob (the
//   controller's ◀ ▶ too: nav.ts hands them to a horizontal slider), ↑ ↓ are nav.ts's. The value is
//   written once: at the release, or 600 ms after the last key.
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useDsTexts } from '@/design-system/lib/texts'
import { dispatchNav, keyToNav } from '@/nav'
import { SPEED_KEY_DELAY_MS, type SpeedStop, keyStop, nearestStop, stopAt } from './speed'
import {
  SPEED,
  SPEED_FILL,
  SPEED_HEAD,
  SPEED_LABEL,
  SPEED_MODE,
  SPEED_NOW,
  SPEED_RAIL,
  SPEED_SCALE,
  SPEED_STOP,
  SPEED_THUMB,
  SPEED_TICK,
  SPEED_TICKS,
  SPEED_TRACK,
  SPEED_VALUE,
} from './variants'

const props = defineProps<{
  slowStops: readonly SpeedStop[]
  normal: SpeedStop
  fastStops: readonly SpeedStop[]
  range?: boolean
  /** One knob: no scale under it (the first-run's sample, frame a01-112). */
  noScale?: boolean
}>()
const model = defineModel<string>({ default: '' })
const slowModel = defineModel<string>('slow', { default: '' })
const fastModel = defineModel<string>('fast', { default: '' })
const texts = useDsTexts()

const stops = computed(() => [...props.slowStops, props.normal, ...props.fastStops])
const one = computed(() => props.slowStops.length)
const last = computed(() => stops.value.length - 1)
const pos = (i: number) => stopAt(i, props.slowStops.length, props.fastStops.length)
const indexOf = (value: string, fallback: number) => {
  const i = stops.value.findIndex(s => s.value === value)
  return i < 0 ? fallback : i
}

type Knob = 'one' | 'slow' | 'fast'
const KNOBS: readonly Knob[] = ['one', 'slow', 'fast']
// The knobs' stops while they move; written to the models at the commit.
const at = ref({ one: 0, slow: 0, fast: 0 })
watch(
  [() => model.value, () => slowModel.value, () => fastModel.value, stops],
  () => {
    at.value = {
      one: indexOf(model.value, one.value),
      slow: indexOf(slowModel.value, 0),
      fast: indexOf(fastModel.value, last.value),
    }
  },
  { immediate: true },
)
/** The stops a knob may take: the range's Lento below 1×, Veloce above. */
const bounds = (k: Knob): [number, number] =>
  k === 'slow' ? [0, one.value - 1] : k === 'fast' ? [one.value + 1, last.value] : [0, last.value]

function commit(k: Knob) {
  const value = stops.value[at.value[k]]?.value
  if (value === undefined) return
  if (k === 'one') model.value = value
  else if (k === 'slow') slowModel.value = value
  else fastModel.value = value
}

/** «Lento», «Normale», «Veloce» for a stop. */
const mode = (i: number) =>
  i < one.value
    ? texts.value.speedSlow
    : i === one.value
      ? texts.value.speedNormal
      : texts.value.speedFast
const valueText = (i: number) => {
  const s = stops.value[i]
  if (!s) return ''
  return s.short ? s.label : `${s.label}, ${mode(i)}`
}

// The pointer: the nearest stop of the band, then the drag; written at the release.
const track = ref<HTMLElement | null>(null)
let dragging: Knob | null = null
function pctOf(e: PointerEvent): number {
  const r = track.value?.getBoundingClientRect()
  if (!r || r.width === 0) return 0
  return Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100))
}
function knobFor(pct: number): Knob {
  if (!props.range) return 'one'
  return pct < 50 ? 'slow' : 'fast'
}
function place(k: Knob, pct: number) {
  const [from, to] = bounds(k)
  at.value = {
    ...at.value,
    [k]: nearestStop(pct, props.slowStops.length, props.fastStops.length, from, to),
  }
}
function down(e: PointerEvent) {
  // The main button only; no text selection and no focus by the browser (the knob takes it).
  if (e.button !== 0) return
  e.preventDefault()
  const pct = pctOf(e)
  dragging = knobFor(pct)
  // The release writes this knob: a step of the keys still waiting is dropped for it.
  cancel(dragging)
  place(dragging, pct)
  track.value?.setPointerCapture?.(e.pointerId)
  thumbs.value[dragging]?.focus()
}
function move(e: PointerEvent) {
  if (dragging) place(dragging, pctOf(e))
}
function up() {
  if (!dragging) return
  commit(dragging)
  dragging = null
}

// The keys: a step at once on screen, written 600 ms after the last one.
const thumbs = ref<Partial<Record<Knob, HTMLElement>>>({})
const keep = (k: Knob) => (el: unknown) => {
  if (el instanceof HTMLElement) thumbs.value[k] = el
}
// One wait per knob (the range's two never drop each other's step); a knob losing the focus, or
// the slider going away, writes its step at once instead of dropping it.
const timers: Partial<Record<Knob, ReturnType<typeof setTimeout>>> = {}
function cancel(k: Knob): boolean {
  const t = timers[k]
  if (t === undefined) return false
  clearTimeout(t)
  delete timers[k]
  return true
}
function flush(k: Knob) {
  if (cancel(k)) commit(k)
}
function later(k: Knob) {
  cancel(k)
  timers[k] = setTimeout(() => {
    delete timers[k]
    commit(k)
  }, SPEED_KEY_DELAY_MS)
}
function keys(e: KeyboardEvent, k: Knob) {
  if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
    const action = keyToNav(e)
    e.preventDefault()
    e.stopPropagation()
    if (action) dispatchNav(action)
    return
  }
  const [from, to] = bounds(k)
  const next = keyStop(e.key, at.value[k], from, to)
  // At an end the key is left alone: nav.ts takes it (`ownsArrow` reads the knob's
  // `aria-valuenow` against its `aria-valuemin` / `-max`) and moves on spatially.
  if (next === null || next === at.value[k]) return
  e.preventDefault()
  at.value = { ...at.value, [k]: next }
  later(k)
}
onBeforeUnmount(() => KNOBS.forEach(flush))

const knobs = computed<Knob[]>(() => (props.range ? ['slow', 'fast'] : ['one']))
const chosen = (i: number) => knobs.value.some(k => at.value[k] === i)
// The knobs' places and the fill (from 1× to the knob, or from Lento to Veloce), in % of the track.
const vars = computed(() => {
  const [from, to] = props.range
    ? [pos(at.value.slow), pos(at.value.fast)]
    : [Math.min(50, pos(at.value.one)), Math.max(50, pos(at.value.one))]
  return {
    '--pos': `${pos(at.value.one)}%`,
    '--slow': `${pos(at.value.slow)}%`,
    '--fast': `${pos(at.value.fast)}%`,
    '--fill-l': `${from}%`,
    '--fill-w': `${to - from}%`,
  }
})
const knobName = (k: Knob) =>
  k === 'one'
    ? texts.value.speedLabel
    : texts.value.speedOf.replace(
        '{mode}',
        k === 'slow' ? texts.value.speedSlow : texts.value.speedFast,
      )
const knobText = (k: Knob) =>
  k === 'one'
    ? valueText(at.value.one)
    : `${k === 'slow' ? texts.value.speedSlow : texts.value.speedFast}, ${stops.value[at.value[k]]?.label ?? ''}`
</script>

<template>
  <div
    data-slot="ed-speed"
    :data-range="range ? '' : undefined"
    :data-v="range ? undefined : at.one"
    :data-slow="range ? at.slow : undefined"
    :data-fast="range ? at.fast : undefined"
    :style="vars"
    :class="SPEED"
  >
    <div data-slot="ed-speed__head" :class="SPEED_HEAD">
      <span v-if="!range" data-slot="ed-speed__now" :class="SPEED_NOW">
        <span data-slot="ed-speed__label" :class="SPEED_LABEL">{{ texts.speedLabel }}</span>
        <b data-slot="ed-speed__value" :class="SPEED_VALUE">{{ stops[at.one]?.label }}</b>
        <span data-slot="ed-speed__mode" :class="SPEED_MODE">{{ mode(at.one) }}</span>
      </span>
      <template v-else>
        <span v-for="k in knobs" :key="k" data-slot="ed-speed__now" :class="SPEED_NOW">
          <span data-slot="ed-speed__mode" :class="SPEED_MODE">{{
            k === 'slow' ? texts.speedSlow : texts.speedFast
          }}</span>
          <b data-slot="ed-speed__value" :class="SPEED_VALUE">{{ stops[at[k]]?.label }}</b>
        </span>
      </template>
    </div>
    <div
      ref="track"
      data-slot="ed-speed__track"
      :class="SPEED_TRACK"
      @pointerdown="down"
      @pointermove="move"
      @pointerup="up"
      @pointercancel="up"
    >
      <span data-slot="ed-speed__rail" :class="SPEED_RAIL" />
      <span data-slot="ed-speed__fill" :class="SPEED_FILL" />
      <span data-slot="ed-speed__ticks" :class="SPEED_TICKS">
        <i
          v-for="(s, i) in stops"
          :key="s.value"
          :data-one="i === one ? '' : undefined"
          :style="{ left: `${pos(i)}%` }"
          :class="SPEED_TICK"
        />
      </span>
      <span
        v-for="k in knobs"
        :key="k"
        :ref="keep(k)"
        data-slot="ed-speed__thumb"
        :data-knob="k"
        data-ring
        role="slider"
        tabindex="0"
        data-orientation="horizontal"
        data-reka-collection-item
        aria-orientation="horizontal"
        :aria-label="knobName(k)"
        :aria-valuemin="bounds(k)[0]"
        :aria-valuemax="bounds(k)[1]"
        :aria-valuenow="at[k]"
        :aria-valuetext="knobText(k)"
        :style="{ left: `var(--${k === 'one' ? 'pos' : k})` }"
        :class="SPEED_THUMB"
        @keydown="keys($event, k)"
        @blur="flush(k)"
      />
    </div>
    <div
      v-if="range || !noScale"
      data-slot="ed-speed__scale"
      aria-hidden="true"
      :class="SPEED_SCALE"
    >
      <span
        v-for="(s, i) in stops"
        :key="s.value"
        :data-one="i === one ? '' : undefined"
        :data-on="chosen(i) ? '' : undefined"
        :data-keep="i === 0 || i === one || i === last ? '' : undefined"
        :style="i === 0 || i === last ? undefined : { left: `${pos(i)}%` }"
        :class="SPEED_STOP"
        >{{ s.short ?? s.label }}</span
      >
    </div>
  </div>
</template>
