<script setup lang="ts">
// A first-run step's head (`ed-onb__head`, frames a01-104 … a01-153): «Passo N di 3» when the step
// has one, the title (it names the page: `titleId`), and the line under it in the slot.
import { HERO_CONSOLE, heroTitleVariants } from '@/design-system/components/details-hero/variants'
import { PAGE_LEAD } from '@/design-system/components/section-page/variants'

defineProps<{ titleId: string; title: string; console?: string }>()
</script>

<template>
  <div class="ed-onb__head">
    <p v-if="console" data-slot="ed-hero__console" :class="HERO_CONSOLE">{{ console }}</p>
    <h1 :id="titleId" data-slot="ed-hero__title" :class="heroTitleVariants()">{{ title }}</h1>
    <p data-slot="ed-page__lead" :class="PAGE_LEAD"><slot /></p>
  </div>
</template>
