<script setup lang="ts">
// The two answers to the changes «in prova»: undo them, or save them for this game.
import { useI18n } from '@/i18n/typed'
import { Save, Undo2 } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'

defineEmits<{ discard: []; commitGame: [] }>()

const { t } = useI18n()
</script>

<template>
  <Button
    :variant="ButtonVariant.Soft"
    :size="ButtonSize.MenuPair"
    class="min-w-legacy-0"
    :icon="Undo2"
    @click="$emit('discard')"
  >
    {{ t('qm.undo') }}
  </Button>
  <Button
    :variant="ButtonVariant.Strong"
    :size="ButtonSize.MenuPair"
    class="min-w-legacy-0"
    :icon="Save"
    @click="$emit('commitGame')"
  >
    {{ t('qm.saveGame') }}
  </Button>
</template>
