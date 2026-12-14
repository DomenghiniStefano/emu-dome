<script setup lang="ts">
// S04 Controller (only while one is connected): the A/B layout (`pad.ab`) as two cards, and a
// press test that says what each button does in the game. The only step with «Salta».
import { useI18n } from '@/i18n/typed'
import { Card, CardPad, CardVariant } from '@/design-system-legacy/components/card'
import type { PadInfo } from '@/emu'
import { gamepadName } from '@/i18n/labels'
import { AB_LAYOUTS, type AbLayout } from '@/lib/controls'
import StepLayout from './StepLayout.vue'
import { Heading, HeadingVariant } from '@/design-system-legacy/components/heading'

defineProps<{
  pad: PadInfo
  ab: AbLayout
  /** The last press: what it is on the controller and what the game gets (null: unused). */
  pressed: { which: string; button: string | null } | null
}>()
const emit = defineEmits<{ ab: [id: AbLayout] }>()
const { t } = useI18n()

const LAYOUTS = AB_LAYOUTS
</script>

<template>
  <StepLayout wide>
    <Heading as="h1" :variant="HeadingVariant.Display">{{
      t('firstRun.controller.title')
    }}</Heading>
    <p class="m-legacy-0 text-legacy-lead text-legacy-ink-muted">
      {{ t('firstRun.controller.lead', { name: gamepadName(pad) }) }}
    </p>
    <div
      class="grid grid-cols-2 gap-legacy-8 touch:grid-cols-1"
      role="radiogroup"
      :aria-label="t('settings.pad.ab.name')"
    >
      <Card
        v-for="id in LAYOUTS"
        :key="id"
        as="button"
        :variant="CardVariant.ChoiceQuiet"
        :selected="ab === id"
        class="gap-legacy-6"
        role="radio"
        :aria-checked="ab === id"
        :data-nav-initial="id === 'nintendo' ? '' : undefined"
        @click="emit('ab', id)"
      >
        <span class="font-legacy-semibold">{{ t(`settings.pad.ab.option.${id}`) }}</span>
        <span class="text-legacy-caption text-legacy-ink-muted">{{
          t(`firstRun.controller.${id}`)
        }}</span>
      </Card>
    </div>
    <Card
      :pad="CardPad.Snug"
      class="min-h-legacy-press flex-row items-center gap-legacy-10"
      aria-live="polite"
    >
      <span
        v-if="pressed?.button"
        class="grid size-legacy-control-lg flex-none place-items-center rounded-full bg-legacy-accent-soft font-legacy-semibold text-legacy-accent-text"
      >
        {{ pressed.button }}
      </span>
      <span class="text-legacy-ink-muted">
        <template v-if="!pressed">{{ t('firstRun.controller.press') }}</template>
        <i18n-t v-else-if="pressed.button" keypath="firstRun.controller.pressed" scope="global">
          <template #which>{{ pressed.which }}</template>
          <template #button>
            <strong class="text-legacy-ink">{{ pressed.button }}</strong>
          </template>
        </i18n-t>
        <template v-else>
          {{ t('firstRun.controller.unused', { which: pressed.which }) }}
        </template>
      </span>
    </Card>
  </StepLayout>
</template>
