<script setup lang="ts">
// A touch key (Kit `.ed-pad__key`): A B X Y round, L R and Select / Start pills, the quick menu
// round with its glyph, plus a badge on its top right edge with the short text the screen puts in
// its slot (it takes no touch and is not read).
// The screen gives `held` (what its touch handling reads) and its pointer
// handlers, which fall through to the button. Only the quick menu is reachable by a screen reader
// and named; the others serve to play, hidden from it and out of the Tab order. `chosen`: the key
// picked in the layout editor, with the focus ring. In a PadFaces, `data-key` (A B X Y) places it.
import { Menu } from '@lucide/vue'
import { Badge, BadgeTone } from '@/design-system/components/badge'
import { useDsTexts } from '@/design-system/lib/texts'
import { PAD_MENU_BADGE, PAD_MENU_ICON, PadKeyKind, padKeyVariants } from './variants'

const props = withDefaults(defineProps<{ kind?: PadKeyKind; held?: boolean; chosen?: boolean }>(), {
  kind: PadKeyKind.Face,
  held: false,
  chosen: false,
})
const texts = useDsTexts()
</script>

<template>
  <button
    v-if="props.kind === PadKeyKind.Menu"
    type="button"
    data-slot="ed-pad__key"
    :data-held="held || undefined"
    :aria-label="texts.padMenu"
    :class="padKeyVariants({ kind, chosen })"
  >
    <Menu :class="PAD_MENU_ICON" aria-hidden="true" />
    <Badge v-if="$slots.default" :tone="BadgeTone.Cover" :class="PAD_MENU_BADGE" aria-hidden="true">
      <slot />
    </Badge>
  </button>
  <button
    v-else
    type="button"
    data-slot="ed-pad__key"
    :data-held="held || undefined"
    aria-hidden="true"
    tabindex="-1"
    :class="padKeyVariants({ kind, chosen })"
  >
    <slot />
  </button>
</template>
