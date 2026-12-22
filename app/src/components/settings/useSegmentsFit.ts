// A short choice whose options do not fit side by side on the phone (Screens r11 «Salvataggi» -p:
// «Orologio interno») is drawn as a RadioGroup, one per line. Whether they fit is measured on the
// Segmented itself (its options never wrap), so it follows the language, the text size and the
// phone turned: when it is drawn, and when its width changes. As a RadioGroup, the width the
// options needed is kept: the Segmented is drawn again, and measured, only when there is that much
// room or its words change, so one width never goes back and forth. Vue draws both before the
// browser paints. The focus stays on the row: on the chosen option of the other form.
import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue'

/** The Segmented or the RadioGroup, whichever is drawn (looked up in the row: a Segmented's `$el`
 * is not its element, Reka's root being a fragment). */
const DRAWN = '[data-slot="ed-seg"], [data-slot="ed-radio-group"]'

/** `row`: the setting's row; `on`: whether to measure; `words`: the options' texts. */
export function useSegmentsFit(
  row: Ref<{ $el: HTMLElement } | null>,
  on: () => boolean,
  words: () => string,
) {
  const segments = ref(true)
  let needed = 0
  let held = false
  let observer: ResizeObserver | null = null
  const drawn = () => row.value?.$el.querySelector<HTMLElement>(DRAWN) ?? null

  function draw(asSegments: boolean) {
    held = !!drawn()?.contains(document.activeElement)
    segments.value = asSegments
  }
  function measure() {
    const el = drawn()
    if (!el) return
    if (!segments.value) {
      if (el.clientWidth >= needed) draw(true)
    } else if (el.scrollWidth > el.clientWidth) {
      needed = el.scrollWidth
      draw(false)
    }
  }

  watch(
    [row, segments, on],
    () => {
      observer?.disconnect()
      observer = null
      const el = drawn()
      if (!el || !on()) return
      if (held) {
        held = false
        el.querySelector<HTMLElement>('[aria-checked="true"], input:checked')?.focus()
      }
      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(measure)
        observer.observe(el)
      }
      measure()
    },
    { flush: 'post' },
  )
  watch(
    words,
    () => {
      if (!on()) return
      if (segments.value) measure()
      else draw(true)
    },
    { flush: 'post' },
  )
  onBeforeUnmount(() => observer?.disconnect())

  return computed(() => segments.value || !on())
}
