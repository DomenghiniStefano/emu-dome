<script setup lang="ts">
// C02 «Altre azioni» (Screens r09-c02): «Ripristina i pulsanti predefiniti» (this level's
// overrides of this controller type gone), and the two actions not there yet, unavailable with
// the reason under them. The desktop's buttons are the small ones (`small`).
import { useId } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Copy, RotateCcw, Zap } from '@lucide/vue'
import { Button, ButtonEmphasis, ButtonSize, ButtonTone } from '@/design-system/components/button'
import { FieldNote } from '@/design-system/components/field'
import { LabelledBlock } from '@/design-system/components/labelled-block'

const props = defineProps<{ small: boolean }>()
const emit = defineEmits<{ restore: [] }>()
const { t } = useI18n()
const soonId = useId()
const size = () => (props.small ? ButtonSize.Small : ButtonSize.Medium)
</script>

<template>
  <LabelledBlock :title="t('controls.otherActions')">
    <div class="flex flex-col items-start gap-2">
      <Button
        :emphasis="ButtonEmphasis.Low"
        :tone="ButtonTone.Danger"
        :size="size()"
        :icon="RotateCcw"
        @click="emit('restore')"
      >
        {{ t('controls.restoreDefaults') }}
      </Button>
      <Button :size="size()" :icon="Copy" disabled :aria-describedby="soonId">
        {{ t('controls.copyFrom') }}
      </Button>
      <Button :size="size()" :icon="Zap" disabled :aria-describedby="soonId">
        {{ t('controls.turbo') }}
      </Button>
      <FieldNote :id="soonId">{{ t('controls.soon') }}</FieldNote>
    </div>
  </LabelledBlock>
</template>
