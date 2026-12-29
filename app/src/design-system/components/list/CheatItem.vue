<script setup lang="ts">
// Ridisegno 2 · 03 (`ed-item--cheat`, DS.md «Cheat»): one cheat in a list: its name, its format
// and lines under it («GameShark · 2 righe»), at its end the Switch named by the name (in its
// `ed-item__switch`) and «…» («Altre azioni: {name}»). The row does nothing itself: its Switch and
// «…» are the stops. `more` replaces «…» when the screen wraps it in its menu's trigger;
// `noMore` draws the row without «…» (in game, DS.md «In gioco senza «…»»). The row is a `data-nav-row`:
// ↓ from a left-aligned element (the «Trucchi» tab) reaches its Switch before the next left-aligned one.
import { useId } from 'vue'
import { Ellipsis } from '@lucide/vue'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Switch } from '@/design-system/components/switch'
import { useDsTexts } from '@/design-system/lib/texts'
import ListItem from './ListItem.vue'
import { CHEAT_ROW, CHEAT_SWITCH, CHEAT_TITLE, CHEAT_TRAIL } from './variants'

const props = defineProps<{ title: string; sub?: string; disabled?: boolean; noMore?: boolean }>()
const on = defineModel<boolean>({ default: false })
const emit = defineEmits<{ more: [] }>()
defineSlots<{ more?: (p: { label: string }) => unknown }>()
const id = `${useId()}-name`
const texts = useDsTexts()
const label = () => texts.value.orderMore.replace('{name}', props.title)
</script>

<template>
  <ListItem as="div" data-item="cheat" data-nav-row :sub="sub" :class="CHEAT_ROW">
    <template #title
      ><span :id="id" :class="CHEAT_TITLE">{{ title }}</span></template
    >
    <template #trail>
      <span :class="CHEAT_TRAIL">
        <label data-slot="ed-item__switch" :class="CHEAT_SWITCH"
          ><Switch v-model="on" :labelledby="id" :disabled="disabled"
        /></label>
        <slot v-if="!noMore" name="more" :label="label()">
          <Button
            :emphasis="ButtonEmphasis.Low"
            :size="ButtonSize.Small"
            :icon="Ellipsis"
            :label="label()"
            aria-haspopup="menu"
            @click="emit('more')"
          />
        </slot>
      </span>
    </template>
  </ListItem>
</template>
