<script setup lang="ts">
// The line before a Menu's group that destroys (Kit `ed-menu__sep`).
import { MENU_SEPARATOR } from './variants'
</script>

<template>
  <hr data-slot="ed-menu__sep" :class="MENU_SEPARATOR" />
</template>
