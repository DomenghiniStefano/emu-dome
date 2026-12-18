<script setup lang="ts">
// The full-window scene while a game starts (G01, G03) or closes (G14), frames r04-g01-scena-di-
// avvio-d / -p / -t and r04-g14-chiusura-p: the Kit's centred Scene (`ed-hero--center`), the game's
// name over the haze of its colour, and under it the state (default slot: a Progress, and the
// buttons of a wait). `label` / `value`: the scene's own Progress (none with `label` unset: the
// slot draws its own); `held`: the work stopped on a question (closing's failure or slow save,
// #161): no moving bar meanwhile.
import { useId } from 'vue'
import { Progress } from '@/design-system/components/progress'
import { HERO_HAZE, heroTitleVariants } from '@/design-system/components/details-hero/variants'
import { SCENE, SCENE_BAR, SCENE_COLUMN, sceneHaze } from './scene'

withDefaults(
  defineProps<{
    title: string
    /** The cover's colour; none: the design's fallback spots. */
    colour?: string | null
    label?: string
    value?: number | null
    held?: boolean
  }>(),
  { colour: null, label: undefined, value: null, held: false },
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
    <span :class="HERO_HAZE" aria-hidden="true" />
    <h1 :id="titleId" data-slot="ed-hero__title" :class="heroTitleVariants()">{{ title }}</h1>
    <div :class="SCENE_COLUMN">
      <Progress v-if="label && !held" :label :value :class="SCENE_BAR" />
      <slot />
    </div>
  </section>
</template>
