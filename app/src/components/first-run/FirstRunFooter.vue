<script setup lang="ts">
// The first run's actions (Screens r01): on a computer a row under the step, «Indietro» (Low) on
// the left, «Salta» (Low, S04 only) and the main action (High, flat) on the right; on the phone at
// the bottom of the screen, the High the whole width, then «Indietro» under it (beside «Salta» on
// S04). Icons: the main action an arrow, the last step's the library it leads to; «Indietro» a
// chevron, «Salta» skip.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ArrowRight, ChevronLeft, Library, SkipForward } from '@lucide/vue'
import { Button, ButtonEmphasis } from '@/design-system/components/button'

const props = defineProps<{
  phone: boolean
  /** «Indietro» is there from the second step on. */
  canGoBack: boolean
  /** S04: «Salta» is there. */
  skippable: boolean
  /** The main action's label: «Inizia», «Continua», «Vai alla libreria». */
  mainLabel: string
  /** The last step: the main action leads to the library. */
  last?: boolean
}>()
const emit = defineEmits<{ next: []; back: [] }>()
const { t } = useI18n()

const mainIcon = computed(() => (props.last ? Library : ArrowRight))
const { High, Low } = ButtonEmphasis
</script>

<template>
  <footer v-if="phone" class="flex flex-none flex-col gap-1 px-4 pt-3 pb-(--scene-foot-pb)">
    <Button :emphasis="High" :icon="mainIcon" block data-nav-initial @click="emit('next')">
      {{ mainLabel }}
    </Button>
    <div v-if="canGoBack" :class="skippable && 'grid grid-cols-2 gap-2'">
      <Button :emphasis="Low" :icon="ChevronLeft" block @click="emit('back')">
        {{ t('firstRun.back') }}
      </Button>
      <Button v-if="skippable" :emphasis="Low" :icon="SkipForward" block @click="emit('next')">
        {{ t('firstRun.skip') }}
      </Button>
    </div>
  </footer>
  <footer v-else class="mt-(--d-scene-foot-mt) flex w-full items-center gap-(--d-page-actions-gap)">
    <Button v-if="canGoBack" :emphasis="Low" :icon="ChevronLeft" @click="emit('back')">
      {{ t('firstRun.back') }}
    </Button>
    <div class="ml-auto flex gap-(--d-page-actions-gap)">
      <Button v-if="skippable" :emphasis="Low" :icon="SkipForward" @click="emit('next')">
        {{ t('firstRun.skip') }}
      </Button>
      <Button :emphasis="High" :icon="mainIcon" data-nav-initial @click="emit('next')">
        {{ mainLabel }}
      </Button>
    </div>
  </footer>
</template>
