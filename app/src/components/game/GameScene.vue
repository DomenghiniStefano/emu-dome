<script setup lang="ts">
// G14, the full-window scene while a game closes (package a04-015 / -016 / -017 / -024 P, a04-018
// D): the package's centred hero (`ed-hero--center`) with the closing scene (GameClose: Domì takes
// the cover back as the real steps go) as its first child, «Chiusura di …», and under it the state
// as a Progress. The bar stays under a question asked meanwhile (ClosingAsk: slow or failed save),
// as a04-016 / -017 draw it.
import { useId } from 'vue'
import { Progress, ProgressOutcome } from '@/design-system/components/progress'
import { CloseState, GameClose } from '@/design-system/components/game-open'
import { heroTitleVariants } from '@/design-system/components/details-hero/variants'
import { SCENE, SCENE_BAR, SCENE_COLUMN, sceneHaze } from './scene'

withDefaults(
  defineProps<{
    title: string
    state: CloseState
    /** The cover's colour; none: the design's fallback colours. */
    colour?: string | null
    /** The cover's picture the pixels are cut from; none: the game's colour. */
    src?: string
    label?: string
    /** «1 di 2», on the bar's right. */
    detail?: string
    value?: number | null
    outcome?: ProgressOutcome
  }>(),
  {
    colour: null,
    src: undefined,
    label: undefined,
    detail: undefined,
    value: null,
    outcome: ProgressOutcome.Running,
  },
)
const titleId = useId()
</script>

<template>
  <section
    data-slot="ed-hero"
    data-hero="center"
    :aria-labelledby="titleId"
    :class="SCENE"
    :style="sceneHaze(colour)"
  >
    <GameClose :state :src />
    <h1 :id="titleId" data-slot="ed-hero__title" :class="heroTitleVariants()">{{ title }}</h1>
    <div :class="SCENE_COLUMN">
      <Progress v-if="label" :label :detail :value :outcome :class="SCENE_BAR" />
    </div>
  </section>
</template>
