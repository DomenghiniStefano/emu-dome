<script setup lang="ts">
// Kit proposal (library group, «Game cover»): GameCover with the «missing» look drawn in grey with
// the dashed edge instead of faded (the faded cover washes out on the light theme). Only shown on
// the Kit page; GameCover itself is unchanged until the owner decides.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import type { CoverGame } from '@/components/cover/GameCover.vue'
import {
  CoverSize,
  coverBadgeVariants,
  coverTitleVariants,
  coverVariants,
} from '@/components/cover/variants'
import { cn } from '@/design-system-legacy/lib/cn'

const props = withDefaults(
  defineProps<{
    game: CoverGame
    size?: typeof CoverSize.Fill | typeof CoverSize.Small
    missing?: boolean
  }>(),
  { size: CoverSize.Fill, missing: false },
)

const { t } = useI18n()

const image = computed(() => (props.game.cover !== 'generated' ? props.game.coverUrl : null))
const userImage = computed(() => image.value !== null && props.game.cover === 'user')
</script>

<template>
  <div
    :class="
      cn(
        coverVariants({ size }),
        'bg-legacy-cover-tint',
        missing &&
          'outline outline-offset-legacy-inset outline-legacy-line-strong outline-dashed grayscale',
      )
    "
    :style="{ '--cover-tint': game.colour }"
  >
    <img
      v-if="userImage"
      class="absolute inset-legacy-0 size-full object-cover"
      :src="image ?? ''"
      alt=""
    />
    <img
      v-else-if="image"
      class="legacy-pixelated absolute top-[38%] left-1/2 w-legacy-2/5 -translate-1/2 rounded-legacy-control"
      :src="image"
      alt=""
    />
    <span :class="coverBadgeVariants({ size })">{{ t(`consoleShort.${game.console}`) }}</span>
    <span v-if="!userImage" :class="coverTitleVariants({ size })">{{ game.title }}</span>
  </div>
</template>
