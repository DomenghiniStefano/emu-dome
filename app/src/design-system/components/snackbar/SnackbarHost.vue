<script setup lang="ts">
// Where the Snackbars show (Kit `ed-snackbar-host`), one at a time: the screen's shell holds one,
// in the `form` of the place (SnackbarHostForm), and calls `show(item)` (snackbar.ts: the queue,
// an item with the key of one shown updates it). Each leaves after its time (4 s; over the game
// 3; 8 s with an action or an error; an error with «Riprova» or an outcome in progress stays until
// closed, retried or replaced), held while the pointer is on it, while it has the focus and while
// the window is in the background. `hold` (the screen reader, «Tempi più lunghi»): one with an
// action stays. Pressing its action runs it and dismisses it; the focus, if it was there, goes back
// where it came from. `role="status"`: a reader hears it.
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  EMPTY_QUEUE,
  type SnackbarItem,
  type SnackbarQueue,
  dequeue,
  enqueue,
  snackbarDuration,
} from './snackbar'
import Snackbar from './Snackbar.vue'
import { SnackbarHostForm, SnackbarMotion, snackbarHostVariants } from './variants'

const props = withDefaults(
  defineProps<{
    form?: SnackbarHostForm
    hold?: boolean
    /** The action is a key, not a button (the quick menu in TV): the screen calls `act()`. */
    keyAction?: boolean
  }>(),
  { form: SnackbarHostForm.Desk },
)

const queue = ref<SnackbarQueue>(EMPTY_QUEUE)
const current = computed(() => queue.value.current)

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
        tv: props.form === SnackbarHostForm.Tv || props.keyAction,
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

/** The items of `before` no longer in the queue, but for `kept` (an item updated in place keeps
 * the `gone` it brings again). */
function replaced(before: SnackbarQueue, kept: SnackbarItem) {
  const now = new Set([queue.value.current, ...queue.value.waiting])
  return [before.current, ...before.waiting].filter(
    (i): i is SnackbarItem => !!i && !now.has(i) && i.gone !== kept.gone,
  )
}
/** The one shown came in this tick and was never drawn: it is not replaced (snackbar.ts). */
let fresh = false
/** Shows `item`, or queues it behind the one shown. One it replaces (the same key, or a plain
 * outcome) is gone; the focus, if it was on the one replaced, goes back where it came from. */
function show(item: SnackbarItem) {
  const before = queue.value
  queue.value = enqueue(queue.value, item, fresh)
  if (queue.value.current !== before.current) {
    if (before.current && root.value?.contains(document.activeElement)) {
      holds.delete('focus')
      if (cameFrom?.isConnected) cameFrom.focus()
    }
    arm()
    fresh = true
    void nextTick(() => (fresh = false))
  }
  replaced(before, item).forEach(i => i.gone?.())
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
// The handlers are made at render for the item drawn: the bar leaving (`out-in`) stays clickable
// for its exit, and its «Annulla» must not run the action of the one that replaced it.
const handlersOf = (item: SnackbarItem) => ({
  onAction() {
    if (queue.value.current !== item) return
    item.action?.run()
    dismiss()
  },
  onClose() {
    if (queue.value.current === item) dismiss()
  },
})
function focusIn(e: FocusEvent) {
  if (!holds.has('focus') && e.relatedTarget instanceof HTMLElement) cameFrom = e.relatedTarget
  pause('focus')
}
function focusOut(e: FocusEvent) {
  if (!(e.relatedTarget instanceof Node && root.value?.contains(e.relatedTarget))) resume('focus')
}
const background = () => (document.hidden ? pause('window') : resume('window'))
onMounted(() => document.addEventListener('visibilitychange', background))
// Unmounted with items shown or waiting: they are gone too.
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', background)
  stop()
  const { current, waiting } = queue.value
  queue.value = EMPTY_QUEUE
  ;[current, ...waiting].forEach(i => i?.gone?.())
})

/** Runs the action of the one shown, as its button would (a key in its place): false with none. */
function act(): boolean {
  const item = queue.value.current
  if (!item?.action) return false
  item.action.run()
  dismiss()
  return true
}
/** Whether the one shown has an action (the screen shows its key). */
const acting = computed(() => !!queue.value.current?.action)

defineExpose({ show, dismiss, withdraw, act, acting })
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
      :enter-active-class="SnackbarMotion.Enter"
      :leave-active-class="SnackbarMotion.Exit"
    >
      <Snackbar
        v-if="current"
        :key="current.key ?? current.text"
        :text="current.text"
        :tone="current.tone"
        :busy="current.busy"
        :action="current.action"
        :form
        :key-action
        v-bind="handlersOf(current)"
      />
    </Transition>
  </div>
</template>
