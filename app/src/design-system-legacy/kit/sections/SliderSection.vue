<script setup lang="ts">
import { ref } from 'vue'
import { Slider, SliderVariant } from '@/design-system-legacy/components/slider'
import { Switch } from '@/design-system-legacy/components/switch'
import KitIssue from '@/design-system-legacy/kit/KitIssue.vue'
import KitSection from '@/design-system-legacy/kit/KitSection.vue'
import KitState from '@/design-system-legacy/kit/KitState.vue'
import { IssueStatus } from '@/design-system-legacy/kit/review'

const volume = ref(70)
const committed = ref(70)
</script>

<template>
  <KitSection title="Slider">
    <KitState label="Mid value, with its text beside (the caller's); commit on release">
      <div class="flex flex-wrap items-center gap-legacy-12">
        <Slider
          v-model="volume"
          label="Volume"
          :value-text="`${volume}%`"
          @commit="committed = $event"
        />
        <span class="min-w-legacy-value text-right font-legacy-semibold tabular-nums"
          >{{ volume }}%</span
        >
        <span class="text-legacy-caption text-legacy-ink-faint">committed {{ committed }}</span>
      </div>
    </KitState>
    <KitState label="Min">
      <Slider :model-value="0" label="Min" />
    </KitState>
    <KitState label="Max">
      <Slider :model-value="100" label="Max" />
    </KitState>
    <KitState label="Disabled">
      <Slider :model-value="40" disabled label="Disabled" />
    </KitState>
    <KitState label="EdgeFill (settings rows): the fill reaches the track's edge">
      <Slider :model-value="60" :variant="SliderVariant.EdgeFill" label="Strength" />
    </KitState>
    <template #review>
      <KitIssue title="In Chiaro il binario quasi sparisce" :status="IssueStatus.Proposed">
        Il binario è surface-raised con il bordo line: in Chiaro contro una card bianca fa 1,26:1, e
        la manopola bianca si vede solo dalla sua ombra. Lo Switch spento accanto, nella stessa riga
        delle impostazioni, ha il bordo line-strong e si legge bene. Passa il Kit a Chiaro e guarda
        «Min»: della corsa non resta quasi niente.
        <template #current>
          <div
            class="flex items-center gap-legacy-12 rounded-legacy-card bg-legacy-surface p-legacy-12"
          >
            <Slider :model-value="0" label="Track, now" />
            <Switch :model-value="false" aria-label="Beside it" />
          </div>
        </template>
        <template #proposed>
          <div
            class="flex items-center gap-legacy-12 rounded-legacy-card bg-legacy-surface p-legacy-12"
          >
            <Slider
              :model-value="0"
              label="Track, proposed"
              class="[&_[data-slot=slider-track]]:border-legacy-line-strong"
            />
            <Switch :model-value="false" aria-label="Beside it" />
          </div>
        </template>
        <template #solution>
          Il bordo del binario passa a line-strong in slider/variants.ts (anche per EdgeFill), come
          lo Switch spento.
        </template>
      </KitIssue>
    </template>
  </KitSection>
</template>
