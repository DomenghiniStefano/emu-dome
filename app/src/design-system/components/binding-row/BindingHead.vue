<script setup lang="ts">
// The column names over a group of BindingRows, the Kit's two pairs (`kind`): «Nel gioco · Sul
// controller» for the game's keys, «Azione · Tasto» for the shortcuts. Hidden from a screen reader,
// the group has its own name.
import { computed } from 'vue'
import { useDsTexts } from '@/design-system/lib/texts'
import { BINDING_HEAD, BINDING_HEAD_KEY, BindingHeadKind } from './variants'

const props = defineProps<{ kind: BindingHeadKind }>()
const texts = useDsTexts()
const names = computed(() =>
  props.kind === BindingHeadKind.Game
    ? [texts.value.bindHeadGame, texts.value.bindHeadController]
    : [texts.value.bindHeadAction, texts.value.bindHeadKey],
)
</script>

<template>
  <div data-slot="ed-bind-head" aria-hidden="true" :class="BINDING_HEAD">
    <span>{{ names[0] }}</span>
    <span :class="BINDING_HEAD_KEY">{{ names[1] }}</span>
  </div>
</template>
