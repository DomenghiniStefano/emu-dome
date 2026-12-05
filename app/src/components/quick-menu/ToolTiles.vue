<script setup lang="ts">
// The tools on desktop (Strumenti): one tile each; those that cannot be used are disabled and
// the note under them says why. A tool with a key (G12) shows it under its name.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Card, CardVariant } from '@/design-system/components/card'
import { Kbd, KbdSize, KbdVariant } from '@/design-system/components/kbd'
import type { MenuHints } from './hints'
import { ToolId, type Tool } from './tools'
import { openerMark } from './view'
import { LabelledBlock } from '@/design-system/components/labelled-block'

const props = defineProps<{
  tools: Tool[]
  /** The keys of the tools that have one, with the input in use. */
  hints: MenuHints
  /** Why the disabled tools cannot be used; '' with none. */
  note: string
}>()
defineEmits<{ run: [Tool, Event] }>()

const { t } = useI18n()

/** The tool's key, if it has one. */
const HINT: Partial<Record<ToolId, keyof MenuHints>> = {
  [ToolId.Screenshot]: 'shot',
  [ToolId.Fullscreen]: 'full',
  [ToolId.KeyTable]: 'keys',
}
const hintOf = (tool: Tool) => {
  const key = HINT[tool.id]
  return key ? props.hints[key] : undefined
}

/** Five tools in a row, else four: the last tile takes what a short last row leaves (seven). */
const columns = computed(() => (props.tools.length === 5 ? 'grid-cols-5' : 'grid-cols-4'))
const spansLast = computed(() => props.tools.length % 4 === 3)
</script>

<template>
  <LabelledBlock :title="t('qm.toolsTitle')" :aria-label="t('qm.toolsTitle')">
    <div class="grid gap-8" :class="columns">
      <Card
        v-for="(x, i) in tools"
        :key="x.id"
        v-bind="openerMark(x.id)"
        as="button"
        :variant="CardVariant.Tool"
        :selected="x.pressed"
        class="min-w-0 gap-6"
        :class="spansLast && i === tools.length - 1 && 'col-span-2'"
        :disabled="!x.available"
        :aria-pressed="x.pressed"
        @click="$emit('run', x, $event)"
      >
        <component :is="x.icon" :size="20" :stroke-width="1.75" aria-hidden="true" />
        {{ t(x.label) }}
        <Kbd v-if="hintOf(x)" :variant="KbdVariant.Hint" :size="KbdSize.Small">{{ hintOf(x) }}</Kbd>
      </Card>
    </div>
    <span v-if="note" class="text-caption text-ink-muted">{{ note }}</span>
  </LabelledBlock>
</template>
