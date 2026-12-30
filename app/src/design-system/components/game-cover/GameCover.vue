<script setup lang="ts">
// A game's cover (Kit «GameCover»). Drawn only: the screen gives the game's name, its colour (the
// one the app reads from the cover, `#rrggbb`), its console's short name and its picture if any;
// loading and choosing the picture stay in the app's cover code.
//
// - `src`: the user's picture, filling the cover; if it does not load, the generated cover comes
//   back (never a broken image). `icon`: a ROM's icon (DS, 3DS), whole pixels on the game's colour.
//   Neither: the generated cover, as the Kit's preview renders it (UX item 46): the colour, the
//   name at the foot and the `console` Badge at the top; under 80 px the initial instead.
// - `named`: the name on an icon's cover too, where it has no name beside it (an image choice).
// - `missing` (the game cannot be reached) and `remote` (only on Google Drive): dimmed; the reason,
//   or the Drive note, is the holder's to write.
// - The hero's cover (`Hero`, `HeroCompact`) arrives with its page moving in: its picture, already
//   loaded by the library's tile, is fetched at once and decoded before the frame that shows it,
//   so the cover never shows its bare field for a moment and then the picture. Elsewhere lazy.
// - `badges` slot: state badges (BadgeTone.Cover), after the generated cover's console Badge.
import type { HTMLAttributes } from 'vue'
import { computed, ref, watch } from 'vue'
import { Badge, BadgeTone } from '@/design-system/components/badge'
import { cn } from '@/design-system/lib/cn'
import { COVER_FIELD, COVER_MARK, gameColour, monogram } from './gameCover'
import {
  COVER_BADGES,
  COVER_ICON,
  COVER_IMAGE,
  COVER_MONO,
  COVER_TITLE,
  CoverSize,
  coverVariants,
} from './variants'

const props = withDefaults(
  defineProps<{
    title: string
    color: string
    /** The console's short name, on a generated cover: «GBA». */
    console?: string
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
const slots = defineSlots<{ badges?: () => unknown }>()

const broken = ref(false)
watch(
  () => props.src,
  () => (broken.value = false),
)
const picture = computed(() => (props.src && !broken.value ? props.src : undefined))
const generated = computed(() => !picture.value && !props.icon)
const consoleBadge = computed(() => (generated.value ? props.console : undefined))
const colours = computed(() => ({
  '--cover-field': gameColour(props.color, COVER_FIELD),
  // Without a colour the mark keeps the cover's ink.
  '--cover-mark': gameColour(props.color, COVER_MARK, 'var(--on-cover)'),
}))
const mark = computed(() => monogram(props.title))
const hero = computed(() => props.size === CoverSize.Hero || props.size === CoverSize.HeroCompact)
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
      :loading="hero ? 'eager' : 'lazy'"
      :decoding="hero ? 'sync' : 'async'"
      :class="COVER_IMAGE"
      @error="broken = true"
    />
    <template v-else>
      <img v-if="icon" data-slot="ed-cover__icon" :src="icon" alt="" :class="COVER_ICON" />
      <span v-else data-slot="ed-cover__mono" :class="COVER_MONO">{{ mark }}</span>
      <p v-if="generated || named" data-slot="ed-cover__title" :class="COVER_TITLE">{{ title }}</p>
    </template>
    <span v-if="consoleBadge || slots.badges" data-slot="ed-cover__badges" :class="COVER_BADGES"
      ><Badge v-if="consoleBadge" :tone="BadgeTone.Cover">{{ consoleBadge }}</Badge
      ><slot name="badges"
    /></span>
  </span>
</template>
