<script setup lang="ts">
// One game's cover for the screens that hold a library game (or one known only by its title,
// Drive): the design system's GameCover (Kit «GameCover», 4:5) fed from the game. The user's
// image is its picture, the ROM icon its icon, otherwise the generated cover (the game's colour
// and its mark); a picture that fails to load falls back to the generated one (GameCover's own).
//
// Kept for the screens not redone yet (Ridisegno 15): their size names map to the Kit's, the
// console badge and the «N versioni» tag are gone from the cover (Kit: the console goes in the
// meta, the versions in the tile's line), and the name is written on it only where nothing beside
// it says it (an image choice, `CoverSize.Choice`).
import { computed, type HTMLAttributes } from 'vue'
import { CoverSize as KitSize, GameCover as Cover } from '@/design-system/components/game-cover'
import type { LibraryGame } from '@/emu'
import { CoverSize } from './variants'

/** What a cover shows of a game: a library game, or one known only by its title (Drive). */
export type CoverGame = Pick<LibraryGame, 'console' | 'title' | 'colour' | 'cover' | 'coverUrl'>

const props = withDefaults(
  defineProps<{
    game: CoverGame
    size?: CoverSize
    /** Kept for its callers: the Kit draws no console badge on a cover. */
    badge?: boolean
    /** The name on a cover without a picture, where nothing beside it says it. */
    title?: boolean
    missing?: boolean
    /** Kept for its callers: the Kit writes the versions beside the cover. */
    versions?: number
    class?: HTMLAttributes['class']
  }>(),
  { size: CoverSize.Fill, badge: true, title: true, missing: false, versions: 0, class: undefined },
)

const KIT_SIZE: Record<CoverSize, KitSize> = {
  [CoverSize.Fill]: KitSize.Fill,
  [CoverSize.Choice]: KitSize.Fill,
  [CoverSize.Compact]: KitSize.Fill,
  [CoverSize.Shelf]: KitSize.Fill,
  [CoverSize.Thumb]: KitSize.Thumb,
  [CoverSize.ListRow]: KitSize.List,
  [CoverSize.Row]: KitSize.Row,
  [CoverSize.Small]: KitSize.Small,
  [CoverSize.Hero]: KitSize.Hero,
  [CoverSize.TvHero]: KitSize.HeroCompact,
}
const picture = computed(() => props.game.coverUrl ?? undefined)
</script>

<template>
  <Cover
    :title="game.title"
    :color="game.colour"
    :src="game.cover === 'user' ? picture : undefined"
    :icon="game.cover === 'icon' ? picture : undefined"
    :size="KIT_SIZE[size]"
    :named="title && size === CoverSize.Choice"
    :missing
    :class="props.class"
  />
</template>
