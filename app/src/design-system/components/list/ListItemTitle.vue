<script setup lang="ts">
// Kit `ed-item__title`: ListItem's title, also drawn alone in a row's trail (r12-t01: a game's size).
import { ITEM_TITLE } from './variants'
</script>

<template>
  <span data-slot="ed-item__title" :class="ITEM_TITLE"><slot /></span>
</template>
