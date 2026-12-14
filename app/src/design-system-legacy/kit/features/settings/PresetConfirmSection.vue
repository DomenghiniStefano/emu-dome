<script setup lang="ts">
// The confirmation before a settings preset is applied (PresetConfirmView, FlowDialog): the list
// of changes, none to change, and the changes still being read. Each opens from its button; any
// answer closes it. The real dialog (PresetConfirmDialog) asks Rust for the changes, which the
// Kit has no backend for.
import { ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Button } from '@/design-system-legacy/components/button'
import PresetConfirmView from '@/components/settings/PresetConfirmView.vue'
import { changeRows } from '@/components/settings/presetChanges'
import KitSection from '@/design-system-legacy/kit/KitSection.vue'
import KitState from '@/design-system-legacy/kit/KitState.vue'
import { KitGroup } from '@/design-system-legacy/kit/review'
import { entry, schema } from './mock'

type Shown = 'changes' | 'none' | 'reading' | null
const shown = ref<Shown>(null)
const close = () => (shown.value = null)

const { t, te } = useI18n()
// Made-up changes of «Fedele all'originale», worded as Rust's plan is turned into text.
const kit = {
  ...schema,
  entries: [
    entry('video.filter', {
      kind: {
        type: 'choice',
        style: 'segments',
        options: ['none', 'light', 'soft'],
        moreAtRuntime: false,
      },
    }),
    entry('fx.fxpick', {
      kind: { type: 'choice', style: 'cards', options: ['none', 'lcd'], moreAtRuntime: false },
    }),
    entry('speed.rew'),
  ],
}
const rows = changeRows(
  [
    { key: 'video.filter', from: 'light', to: 'none' },
    { key: 'fx.fxpick', from: 'none', to: 'lcd' },
    { key: 'speed.rew', from: true, to: false },
  ],
  kit,
  { t, te },
)
</script>

<template>
  <KitSection title="Preset confirmation" :group="KitGroup.Settings">
    <KitState label="The changes: «<setting>: <old> → <new>», Applica (accent, focus) / Annulla">
      <Button @click="shown = 'changes'">Apply a preset</Button>
    </KitState>
    <KitState label="Nothing to change: the way out only">
      <Button @click="shown = 'none'">Nothing changes</Button>
    </KitState>
    <KitState label="Changes still being read: Applica turns">
      <Button @click="shown = 'reading'">Reading</Button>
    </KitState>

    <PresetConfirmView
      v-if="shown === 'changes'"
      preset="faithful"
      :rows="rows"
      :busy="false"
      escape-closes
      @apply="close"
      @close="close"
    />
    <PresetConfirmView
      v-if="shown === 'none'"
      preset="performance"
      :rows="[]"
      :busy="false"
      escape-closes
      @apply="close"
      @close="close"
    />
    <PresetConfirmView
      v-if="shown === 'reading'"
      preset="quality"
      :rows="null"
      :busy="false"
      escape-closes
      @apply="close"
      @close="close"
    />
  </KitSection>
</template>
