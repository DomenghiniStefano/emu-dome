<script setup lang="ts">
// The details head's actions (`ed-hero__actions`), all Large: «Riprendi» / «Gioca», the Scene's
// High and where the focus starts in TV; the favourites, a Medium (the heart full and «Togli dai
// preferiti» while the game is one; on the phone the heart alone, its words kept for a screen
// reader); «…», a Low icon with the Menu (its items in the `menu` slot). DetailsHero's part.
import { computed, h, useTemplateRef } from 'vue'
import { Ellipsis, Heart, Play } from '@lucide/vue'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Menu } from '@/design-system/components/menu'
import { useDsTexts } from '@/design-system/lib/texts'
import { HERO_FAV, HERO_FAV_TEXT, HeroActionsPlace, heroActionsVariants } from './variants'

const props = defineProps<{
  title: string
  consoleName: string
  resume?: boolean
  favourite?: boolean
  missing?: boolean
  /** The missing file's warning, which describes «Riprendi». */
  warning: string
  /** The warning gives the screen's reason: «Riprendi» stays pressable, its press the way back. */
  explained?: boolean
  /** Where the row is drawn: the head, or the Game form's two copies. */
  place?: HeroActionsPlace
}>()
const emit = defineEmits<{ play: []; favourite: [] }>()
const menu = defineModel<boolean>('menu', { default: false })
// Of the Game form's two copies only the one laid out opens its Menu (a Menu's panel leaves the
// row for the page, so the hidden copy's would show too).
const root = useTemplateRef<HTMLElement>('root')
const open = computed({
  get: () =>
    menu.value &&
    (props.place === undefined ||
      props.place === HeroActionsPlace.Head ||
      !!root.value?.getClientRects().length),
  set: value => {
    menu.value = value
  },
})
defineSlots<{ menu?: () => unknown }>()
const texts = useDsTexts()
const blocked = computed(() => props.missing && !props.explained)

const FullHeart = (p: Record<string, unknown>) => h(Heart, { ...p, fill: 'currentColor' })
</script>

<template>
  <div ref="root" data-slot="ed-hero__actions" :class="heroActionsVariants({ place })">
    <Button
      :emphasis="ButtonEmphasis.High"
      :size="ButtonSize.Large"
      :icon="Play"
      :disabled="blocked"
      :aria-describedby="missing ? warning : undefined"
      :data-nav-initial="blocked ? undefined : ''"
      @click="emit('play')"
      >{{ resume ? texts.gameResume : texts.gamePlay }}</Button
    >
    <Button
      :emphasis="ButtonEmphasis.Medium"
      :size="ButtonSize.Large"
      :icon="favourite ? FullHeart : Heart"
      :class="HERO_FAV"
      @click="emit('favourite')"
      ><span :class="HERO_FAV_TEXT">{{
        favourite ? texts.heroFavRemove : texts.heroFavAdd
      }}</span></Button
    >
    <Menu
      v-if="$slots.menu"
      v-model:open="open"
      :label="texts.gameActions"
      :title
      :meta="consoleName"
    >
      <template #trigger>
        <Button
          :emphasis="ButtonEmphasis.Low"
          :size="ButtonSize.Large"
          :icon="Ellipsis"
          :label="texts.heroMore"
        />
      </template>
      <slot name="menu" />
    </Menu>
  </div>
</template>
