<script setup lang="ts">
// A banner (Kit «Banner»): a state of the page that stays true until something changes (a games
// folder out of reach, an unreadable save, a service's status). Its title says what happened, never
// «Errore»; the default slot says what to do. Not focusable: its actions are.
//
// - `actions` slot: small Buttons, a Medium alone or a High and a Low (never two Highs).
// - `closable`: a Low «×» (named by the design system's «Chiudi») closes it (`close`); it never
//   closes by itself.
// - Status layout: `meta` slot (the line under the title), `meter` slot (a Progress and its note).
// - `foot` slot: a text line after the actions (Ridisegno 19: the phone's changes in trial, frame
//   r06-g07-modifiche-in-prova-p, end with «Salva invece per tutti i giochi …»).
import { computed } from 'vue'
import type { Component, HTMLAttributes } from 'vue'
import { CircleX, Info, TriangleAlert, X } from '@lucide/vue'
import { cn } from '@/design-system/lib/cn'
import { Surface } from '@/design-system/lib/surface'
import { useDsTexts } from '@/design-system/lib/texts'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import {
  BANNER_CLOSE,
  BANNER_ICON,
  BANNER_MAIN,
  BANNER_META,
  BANNER_METER,
  BANNER_TEXT,
  BANNER_TITLE,
  BANNER_TITLES,
  BannerLayout,
  BannerTone,
  bannerActionsVariants,
  bannerBodyVariants,
  bannerIconVariants,
  bannerVariants,
} from './variants'

const props = withDefaults(
  defineProps<{
    /** What happened; none in a banner whose text says it all (a BindingRow's key already used,
     * Kit `ed-bind-resolve`): no heading, no gap. */
    title?: string
    tone?: BannerTone
    layout?: BannerLayout
    /** A close button («×»). */
    closable?: boolean
    /** Another icon than the tone's: a status card that is fine (`circle-check`, Kit «Tutto è
     * sincronizzato»). */
    icon?: Component
    /** A status card's title element, for the page's heading levels. */
    titleAs?: string
    class?: HTMLAttributes['class']
  }>(),
  { tone: BannerTone.Neutral, layout: BannerLayout.Block, titleAs: 'h4' },
)
defineEmits<{ close: [] }>()

const ICONS = {
  [BannerTone.Neutral]: Info,
  [BannerTone.Warning]: TriangleAlert,
  [BannerTone.Danger]: CircleX,
} as const
const texts = useDsTexts()
const status = computed(() => props.layout === BannerLayout.Status)
</script>

<template>
  <component
    :is="status ? 'section' : 'div'"
    data-slot="ed-banner"
    :data-surface="Surface.Overlay"
    :role="status ? undefined : 'status'"
    :class="cn(bannerVariants({ tone, layout }), props.class)"
  >
    <span data-slot="ed-banner__icon" :class="bannerIconVariants({ tone })">
      <component :is="icon ?? ICONS[tone]" :class="BANNER_ICON" aria-hidden="true" />
    </span>
    <div data-slot="ed-banner__body" :class="bannerBodyVariants({ layout })">
      <div v-if="status" data-slot="ed-banner__main" :class="BANNER_MAIN">
        <div data-slot="ed-banner__titles" :class="BANNER_TITLES">
          <!-- Ridisegno 23: `title` slot for the Cloud's hidden state word before the title
               («Sincronizzato: Tutto è sincronizzato»); the default slot is the text under it. -->
          <component :is="titleAs" data-slot="ed-banner__title" :class="BANNER_TITLE"
            ><slot name="title">{{ title }}</slot></component
          >
          <p v-if="$slots.default" data-slot="ed-banner__text" :class="BANNER_TEXT"><slot /></p>
          <p v-if="$slots.meta" :class="BANNER_META"><slot name="meta" /></p>
        </div>
        <div v-if="$slots.meter" data-slot="ed-banner__meter" :class="BANNER_METER">
          <slot name="meter" />
        </div>
      </div>
      <template v-else>
        <p v-if="title" data-slot="ed-banner__title" :class="BANNER_TITLE">{{ title }}</p>
        <p v-if="$slots.default" data-slot="ed-banner__text" :class="BANNER_TEXT"><slot /></p>
      </template>
      <div
        v-if="$slots.actions"
        data-slot="ed-banner__actions"
        :class="bannerActionsVariants({ layout })"
      >
        <slot name="actions" />
      </div>
      <p v-if="$slots.foot" data-slot="ed-banner__text" :class="BANNER_TEXT">
        <slot name="foot" />
      </p>
    </div>
    <Button
      v-if="closable"
      :emphasis="ButtonEmphasis.Low"
      :size="ButtonSize.Small"
      :icon="X"
      :label="texts.close"
      :class="BANNER_CLOSE"
      @click="$emit('close')"
    />
  </component>
</template>
