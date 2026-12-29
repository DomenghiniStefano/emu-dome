<script setup lang="ts">
// The controller's test (Kit «TesterCard»): every key held lights up, the line under them names the
// last one and what it does in the game. Drawn only: the screen reads the controller and gives
// `held` (the ids of the keys down now) and `last`.
//
// - `keys`: the grid, in the Kit's order (L L2 R2 R, the d-pad, A B X Y, Select Start L3 R3), each
//   in its shape and named as the connected controller prints it.
// - `prompt`: what to press while a CaptureField listens («Premi il pulsante… per «B».»).
// - `exitKey`: a controller is connected, «Premi Home per uscire dalla prova» with its Kbd
//   (`exitWords`: other words around it, `{key}` where the Kbd goes). With the controller every key
//   goes to the test, A and B too, Home out (the screen's routing).
// - The test lasts while the card has the focus: it emits `enter` when the focus comes in (and at a
//   press, to start again after Home) and `leave` when the focus goes out of it.
// - The grid is hidden from a screen reader: the status line tells the last press, half a second
//   after the presses stop, so it does not speak at every key.
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import { Card } from '@/design-system/components/card'
import { Kbd, KbdShape } from '@/design-system/components/kbd'
import { useDsTexts } from '@/design-system/lib/texts'
import { textParts, type TesterKey, type TesterPress } from './testerCard'
import {
  TESTER,
  TESTER_ANNOUNCE,
  TESTER_ICON,
  TESTER_KEYS,
  TESTER_NAME,
  TESTER_PROMPT,
  TESTER_STATUS,
  TESTER_TITLE,
  testerKeyVariants,
} from './variants'

const props = defineProps<{
  keys: TesterKey[]
  held: readonly string[]
  last?: TesterPress
  prompt?: string
  exitKey?: string
  exitWords?: string
}>()
const emit = defineEmits<{ enter: []; leave: [] }>()
const texts = useDsTexts()
const titleId = useId()

const down = computed(() => new Set(props.held))
const status = computed(() => {
  const last = props.last
  if (!last) return [{ text: texts.value.testerIdle, name: false }]
  const names: Record<string, string> = {
    button: last.button,
    action: last.action ?? texts.value.testerNothing,
  }
  return textParts(texts.value.testerLast).map(p =>
    'place' in p ? { text: names[p.place] ?? '', name: true } : { text: p.text, name: false },
  )
})
const exitParts = computed(() => textParts(props.exitWords ?? texts.value.testerExit))

// The announcement waits for half a second without presses; nothing is said at the mount.
const announced = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
watch(
  () => status.value.map(p => p.text).join(''),
  text => {
    clearTimeout(timer)
    timer = setTimeout(() => (announced.value = text), 500)
  },
)
onBeforeUnmount(() => clearTimeout(timer))

function focusOut(e: FocusEvent) {
  const card = e.currentTarget as HTMLElement
  if (!card.contains(e.relatedTarget as Node | null)) emit('leave')
}
</script>

<template>
  <Card
    as="section"
    data-slot="ed-tester"
    data-ring
    tabindex="0"
    :aria-labelledby="titleId"
    :class="TESTER"
    @focusin="emit('enter')"
    @click="emit('enter')"
    @focusout="focusOut"
  >
    <h4 :id="titleId" data-slot="ed-tester__title" :class="TESTER_TITLE">
      {{ texts.testerTitle }}
    </h4>
    <p v-if="prompt" data-slot="ed-tester__prompt" :class="TESTER_PROMPT">{{ prompt }}</p>
    <div data-slot="ed-tester__keys" aria-hidden="true" :class="TESTER_KEYS">
      <Kbd
        v-for="k in keys"
        :key="k.id"
        :shape="k.shape"
        :data-down="down.has(k.id) ? 'true' : undefined"
        :class="testerKeyVariants({ shape: k.shape, down: down.has(k.id) })"
      >
        <component :is="k.icon" v-if="k.icon" :class="TESTER_ICON" />
        <template v-else>{{ k.short ?? k.label }}</template>
      </Kbd>
    </div>
    <p data-slot="ed-tester__status" aria-hidden="true" :class="TESTER_STATUS">
      <template v-for="(p, i) in status" :key="i">
        <b v-if="p.name" :class="TESTER_NAME">{{ p.text }}</b>
        <template v-else>{{ p.text }}</template>
      </template>
    </p>
    <p role="status" :class="TESTER_ANNOUNCE">{{ announced }}</p>
    <p v-if="exitKey" data-slot="ed-tester__status" :class="TESTER_STATUS">
      <template v-for="(p, i) in exitParts" :key="i">
        <Kbd v-if="'place' in p" :shape="KbdShape.Shoulder">{{ exitKey }}</Kbd>
        <template v-else>{{ p.text }}</template>
      </template>
    </p>
  </Card>
</template>
