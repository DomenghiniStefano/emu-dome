<script setup lang="ts">
// The touch controls' container (Kit «TouchControls», `.ed-pad`): it gives its parts their style
// («Fumé» or «Contorno», `touch.tskin`) and the letters' colour. Where each part goes is the
// screen's (components/touch): the pad only draws.
import { PAD, PadStyle } from './variants'

withDefaults(defineProps<{ padStyle?: PadStyle }>(), { padStyle: PadStyle.Smoke })
</script>

<template>
  <div data-slot="ed-pad" :data-pad="padStyle" :class="PAD"><slot /></div>
</template>
