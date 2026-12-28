<script setup lang="ts">
// The quick menu's tools (Kit «ToolTiles»): a `group` named after its section («Strumenti», by
// `aria-labelledby` or `aria-label` on it), the ToolTiles in its slot. `note`: why a tool is
// unavailable, under the grid (`ed-qm__note`), tied to every unavailable tile with
// `aria-describedby`. Which tools there are is the screen's («A schermo intero» only on the
// desktop: on the phone and in TV it is not given, and the others close up).
import type { HTMLAttributes } from 'vue'
import { provide, useId } from 'vue'
import { cn } from '@/design-system/lib/cn'
import { TOOL_NOTE_ID } from './toolTiles'
import { TOOL_NOTE, ToolTilesColumns, toolTilesVariants } from './variants'

defineOptions({ inheritAttrs: false })
const props = withDefaults(
  defineProps<{
    columns?: ToolTilesColumns
    /** The TV quick menu's low row (`ed-tools--low`). */
    low?: boolean
    note?: string
    class?: HTMLAttributes['class']
  }>(),
  { columns: ToolTilesColumns.Auto },
)
const noteId = useId()
provide(TOOL_NOTE_ID, () => (props.note ? noteId : undefined))
</script>

<template>
  <div
    v-bind="$attrs"
    role="group"
    data-slot="ed-tools"
    :data-low="low ? '' : undefined"
    :data-row="columns === ToolTilesColumns.Row ? '' : undefined"
    :class="cn(toolTilesVariants({ columns }), props.class)"
  >
    <slot />
  </div>
  <p v-if="note" :id="noteId" data-slot="ed-qm__note" :class="TOOL_NOTE">{{ note }}</p>
</template>
