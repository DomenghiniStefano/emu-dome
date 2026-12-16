<script setup lang="ts">
// A game's cover (Kit «GameCover»). Drawn only: the screen gives the game's name, its colour (the
// one the app reads from the cover, `#rrggbb`) and its picture if any; loading and choosing the
// picture stay in the app's cover code.
//
// - `src`: the user's picture, filling the cover; if it does not load, the generated cover comes
//   back (never a broken image). `icon`: a ROM's icon (DS, 3DS), whole pixels on the game's colour.
//   Neither: the generated cover, the colour and the mark.
// - `named`: the name on the cover, only where it has no name beside it (an image choice); it then
//   takes the mark's place.
// - `missing` (the game cannot be reached) and `remote` (only on Google Drive): dimmed; the reason,
//   or the Drive note, is the holder's to write.
// - `badges` slot: state badges only (BadgeTone.Cover), never the console's (it goes in the meta).
import type { HTMLAttributes } from 'vue'
import { computed, ref, watch } from 'vue'
import { cn } from '@/design-system/lib/cn'
import { COVER_FIELD, COVER_MARK, gameColour, monogram } from './gameCover'
import {
  COVER_BADGES,
  COVER_ICON,
  COVER_IMAGE,
  COVER_TITLE,
  CoverMono,
  CoverSize,
  coverMonoVariants,
  coverVariants,
} from './variants'

const props = withDefaults(
  defineProps<{
    title: string
    color: string
    src?: string
    icon?: string
    size?: CoverSize
    named?: boolean
    missing?: boolean
    remote?: boolean
    class?: HTMLAttributes['class']
  }>(),
  { size: CoverSize.Fill },
)
defineSlots<{ badges?: () => unknown }>()

const broken = ref(false)
watch(
  () => props.src,
  () => (broken.value = false),
)
const picture = computed(() => (props.src && !broken.value ? props.src : undefined))
const colours = computed(() => ({
  '--cover-field': gameColour(props.color, COVER_FIELD),
  // Without a colour the mark keeps the cover's ink.
  '--cover-mark': gameColour(props.color, COVER_MARK, 'var(--on-cover)'),
}))
const mark = computed(() => monogram(props.title))
// The mark a cell larger only on the details' cover (R7 `[data-layout="tv"] .ed-cover--hero
// .ed-cover__mono`); the compact one follows the width rule like any other.
const hero = computed(() => props.size === CoverSize.Hero)
const faded = computed(() => (props.missing ? 'missing' : props.remote ? 'remote' : 'none'))
</script>

<template>
  <span
    data-slot="ed-cover"
    :data-size="size"
    aria-hidden="true"
    :class="cn(coverVariants({ size, faded }), props.class)"
    :style="colours"
  >
    <img
      v-if="picture"
      :src="picture"
      alt=""
      loading="lazy"
      decoding="async"
      :class="COVER_IMAGE"
      @error="broken = true"
    />
    <template v-else>
      <img v-if="icon" data-slot="ed-cover__icon" :src="icon" alt="" :class="COVER_ICON" />
      <p v-if="named" data-slot="ed-cover__title" :class="COVER_TITLE">{{ title }}</p>
      <template v-else-if="!icon">
        <span
          data-slot="ed-cover__mono"
          :data-mono="CoverMono.One"
          :class="coverMonoVariants({ mono: CoverMono.One, hero })"
          >{{ mark.one }}</span
        >
        <span
          data-slot="ed-cover__mono"
          :data-mono="CoverMono.Two"
          :class="coverMonoVariants({ mono: CoverMono.Two, hero })"
          >{{ mark.two }}</span
        >
      </template>
    </template>
    <span v-if="$slots.badges" data-slot="ed-cover__badges" :class="COVER_BADGES"
      ><slot name="badges"
    /></span>
  </span>
</template>
