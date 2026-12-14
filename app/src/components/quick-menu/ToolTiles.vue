<script setup lang="ts">
// The tools on desktop (Strumenti): one tile each; those that cannot be used are disabled and
// the note under them says why. A tool with a key (G12) shows it under its name.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Card, CardVariant } from '@/design-system-legacy/components/card'
import { Kbd, KbdSize, KbdVariant } from '@/design-system-legacy/components/kbd'
import type { MenuHints } from './hints'
import { ToolId, type Tool } from './tools'
import { openerMark } from './view'
import { LabelledBlock } from '@/design-system-legacy/components/labelled-block'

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
// Three a row in the pause's column (#381); the last tile takes what its row leaves.
const LAST_SPAN = ['', 'col-span-3', 'col-span-2'] as const
const lastSpan = computed(() => LAST_SPAN[props.tools.length % 3])
</script>

<template>
  <LabelledBlock :title="t('qm.toolsTitle')" :aria-label="t('qm.toolsTitle')">
    <div class="grid grid-cols-3 gap-legacy-8">
      <Card
        v-for="(x, i) in tools"
        :key="x.id"
        v-bind="openerMark(x.id)"
        as="button"
        :variant="CardVariant.Tool"
        :selected="x.pressed"
        class="min-w-legacy-0 gap-legacy-6"
        :class="i === tools.length - 1 && lastSpan"
        :disabled="!x.available"
        :aria-pressed="x.pressed"
        @click="$emit('run', x, $event)"
      >
        <component
          :is="x.icon"
          :size="20"
          :stroke-width="1.75"
          class="shrink-0"
          aria-hidden="true"
        />
        {{ t(x.label) }}
        <Kbd v-if="hintOf(x)" :variant="KbdVariant.Hint" :size="KbdSize.Small">{{ hintOf(x) }}</Kbd>
      </Card>
    </div>
    <span v-if="note" class="text-legacy-caption text-legacy-ink-muted">{{ note }}</span>
  </LabelledBlock>
</template>
