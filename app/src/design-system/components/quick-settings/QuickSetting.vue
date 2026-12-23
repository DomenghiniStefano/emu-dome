<script setup lang="ts">
// One quick setting (Kit «QuickSettings», `ed-qset__item`): the compact SettingRow of the quick
// menu. Its name, the value with ‹ › to go through the values (`ed-stepper`, InputActions named
// «Valore precedente: …» and «Valore successivo: …»; `first` / `last`: at an end of the list that
// arrow is `aria-disabled`), and where the value comes from.
//
// - `inherited`: the level the value comes from («Come in «Tutti i giochi»»); `origin` any other
//   line («Solo questo gioco»). `trial`: changed and not saved yet, «In prova» before that line.
// - `locked`: why it cannot change here, after a lock; no arrows, the value in `ink-muted`, the
//   stepper a `group` described by the reason.
// - The value is `aria-live="polite"`: a step is heard.
// TV: the tile is the focus' unit; ◀ ▶ step the value, one per press (`data-nav-once`), up and down
// change tile. At an end, or locked, the step goes on to nav.ts, which moves on.
import { computed, ref, useId } from 'vue'
import { ChevronLeft, ChevronRight, Lock } from '@lucide/vue'
import { InputAction } from '@/design-system/components/input'
import { SETTING_MARK } from '@/design-system/components/setting'
import { cn } from '@/design-system/lib/cn'
import { useDsTexts } from '@/design-system/lib/texts'
import { useNavSection } from '@/nav'
import {
  QSET_ITEM,
  QSET_LOCK,
  QSET_MARK,
  QSET_NAME,
  QSET_ORIGIN,
  QSET_ORIGIN_LOCKED,
  QSET_STEPPER,
  QSET_STEPPER_LOCKED,
  QSET_VALUE,
} from './variants'

const props = defineProps<{
  name: string
  value: string
  inherited?: string
  origin?: string
  trial?: boolean
  locked?: string
  /** The value is the list's first: ‹ unavailable. */
  first?: boolean
  /** The value is the list's last: › unavailable. */
  last?: boolean
}>()
const emit = defineEmits<{ previous: []; next: [] }>()
const texts = useDsTexts()

const id = useId()
const ids = { name: `${id}-name`, origin: `${id}-origin` }
const named = (text: string) => text.replace('{name}', props.name)
const originText = computed(() =>
  props.inherited !== undefined
    ? texts.value.settingInherited.replace('{level}', props.inherited)
    : props.origin,
)
const isLocked = computed(() => props.locked !== undefined)

const item = ref<HTMLElement | null>(null)
const inTv = () => !!item.value?.closest('[data-layout="tv"]')
// One step per press only where the tile owns ◀ ▶ (TV); read when the focus comes in, the only time
// nav.ts asks, so a layout changed while mounted is seen.
const tv = ref(false)
useNavSection(item, {
  own: action => {
    if (!inTv() || isLocked.value) return false
    if (action === 'left' && !props.first) emit('previous')
    else if (action === 'right' && !props.last) emit('next')
    else return false
  },
})
</script>

<template>
  <div
    ref="item"
    data-slot="ed-qset__item"
    :data-nav-once="tv ? 'x' : undefined"
    :class="QSET_ITEM"
    @focusin="tv = inTv()"
  >
    <p data-slot="ed-qset__name" :class="QSET_NAME">
      <span :id="ids.name">{{ name }}</span>
    </p>
    <div
      data-slot="ed-stepper"
      data-ring="within"
      role="group"
      :aria-labelledby="ids.name"
      :aria-describedby="isLocked ? ids.origin : undefined"
      :class="cn(QSET_STEPPER, isLocked && QSET_STEPPER_LOCKED)"
    >
      <InputAction
        v-if="!isLocked"
        :icon="ChevronLeft"
        :label="named(texts.qsetPrevious)"
        :disabled="first"
        @click="emit('previous')"
      />
      <span
        data-slot="ed-stepper__value"
        :aria-live="isLocked ? undefined : 'polite'"
        :class="QSET_VALUE"
        >{{ value }}</span
      >
      <InputAction
        v-if="!isLocked"
        :icon="ChevronRight"
        :label="named(texts.qsetNext)"
        :disabled="last"
        @click="emit('next')"
      />
    </div>
    <p
      v-if="isLocked || originText || trial"
      :id="ids.origin"
      data-slot="ed-qset__origin"
      :class="cn(QSET_ORIGIN, isLocked && QSET_ORIGIN_LOCKED)"
    >
      <template v-if="isLocked">
        <Lock :class="QSET_LOCK" aria-hidden="true" />
        <span>{{ locked }}</span>
      </template>
      <template v-else>
        <span v-if="trial" data-slot="ed-setting__mark" :class="cn(SETTING_MARK, QSET_MARK)">{{
          texts.qsetTrial
        }}</span><template v-if="trial && originText"> · </template>{{ originText }}
      </template>
    </p>
  </div>
</template>
