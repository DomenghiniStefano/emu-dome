<script setup lang="ts">
// Where the Snackbars show (Kit `ed-snackbar-host`), one at a time: the screen's shell holds one,
// in the `form` of the place (SnackbarHostForm), and calls `show(item)` (snackbar.ts: the queue,
// an item with the key of one shown updates it). Each leaves after its time (4 s; over the game
// 3; 8 s with an action or an error; an error with «Riprova» or an outcome in progress stays until
// closed, retried or replaced), held while the pointer is on it, while it has the focus and while
// the window is in the background. `hold` (the screen reader, «Tempi più lunghi»): one with an
// action stays. Pressing its action runs it and dismisses it; the focus, if it was there, goes back
// where it came from. `role="status"`: a reader hears it.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  EMPTY_QUEUE,
  type SnackbarItem,
  type SnackbarQueue,
  dequeue,
  enqueue,
  snackbarDuration,
} from './snackbar'
import Snackbar from './Snackbar.vue'
import {
  SNACKBAR_ENTER,
  SNACKBAR_LEAVE,
  SnackbarHostForm,
  snackbarFromVariants,
  snackbarHostVariants,
} from './variants'

const props = withDefaults(defineProps<{ form?: SnackbarHostForm; hold?: boolean }>(), {
  form: SnackbarHostForm.Desk,
})

const queue = ref<SnackbarQueue>(EMPTY_QUEUE)
const current = computed(() => queue.value.current)
const from = computed(() => snackbarFromVariants({ form: props.form }))

// The time left of the one shown, counting only while nothing holds it.
let timer: ReturnType<typeof setTimeout> | undefined
let left: number | null = null
let since = 0
const holds = new Set<string>()

function stop() {
  if (timer === undefined) return
  clearTimeout(timer)
  timer = undefined
  if (left !== null) left -= Date.now() - since
}
function run() {
  if (timer !== undefined || left === null || holds.size) return
  since = Date.now()
  timer = setTimeout(dismiss, left)
}
function arm() {
  stop()
  const item = queue.value.current
  left = item
    ? snackbarDuration(item, {
        game: props.form === SnackbarHostForm.Game,
        tv: props.form === SnackbarHostForm.Tv,
        hold: props.hold,
      })
    : null
  run()
}
function pause(why: string) {
  holds.add(why)
  stop()
}
function resume(why: string) {
  holds.delete(why)
  run()
}

const root = ref<HTMLElement | null>(null)
let cameFrom: HTMLElement | null = null

/** Shows `item`, or queues it behind the one shown. */
function show(item: SnackbarItem) {
  const before = queue.value.current
  queue.value = enqueue(queue.value, item)
  if (queue.value.current !== before) arm()
}
/** The one shown leaves; the next comes. */
function dismiss() {
  const focused = root.value?.contains(document.activeElement)
  holds.delete('focus')
  holds.delete('pointer')
  const left = queue.value.current
  queue.value = dequeue(queue.value)
  arm()
  left?.gone?.()
  if (focused && cameFrom?.isConnected) cameFrom.focus()
}
/** Drops the items whose reason has gone (`gone`: the game they were about closed): the waiting
 * ones go, the one shown leaves as on dismiss and the next comes. */
function withdraw(gone: (item: SnackbarItem) => boolean) {
  const shown = queue.value.current
  const dropped = queue.value.waiting.filter(gone)
  queue.value = { current: shown, waiting: queue.value.waiting.filter(w => !gone(w)) }
  dropped.forEach(w => w.gone?.())
  if (shown && gone(shown)) dismiss()
}
function act(item: SnackbarItem) {
  item.action?.run()
  dismiss()
}
function focusIn(e: FocusEvent) {
  if (!holds.has('focus') && e.relatedTarget instanceof HTMLElement) cameFrom = e.relatedTarget
  pause('focus')
}
function focusOut(e: FocusEvent) {
  if (!(e.relatedTarget instanceof Node && root.value?.contains(e.relatedTarget))) resume('focus')
}
const background = () => (document.hidden ? pause('window') : resume('window'))
onMounted(() => document.addEventListener('visibilitychange', background))
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', background)
  stop()
})

defineExpose({ show, dismiss, withdraw })
</script>

<template>
  <div
    ref="root"
    data-slot="ed-snackbar-host"
    role="status"
    :class="snackbarHostVariants({ form })"
    @pointerenter="pause('pointer')"
    @pointerleave="resume('pointer')"
    @focusin="focusIn"
    @focusout="focusOut"
  >
    <Transition
      mode="out-in"
      :enter-active-class="SNACKBAR_ENTER"
      :leave-active-class="SNACKBAR_LEAVE"
      :enter-from-class="from"
      :leave-to-class="from"
    >
      <Snackbar
        v-if="current"
        :key="current.key ?? current.text"
        :text="current.text"
        :tone="current.tone"
        :busy="current.busy"
        :action="current.action"
        :form
        @action="act(current)"
        @close="dismiss"
      />
    </Transition>
  </div>
</template>
