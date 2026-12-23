<script setup lang="ts">
// The title row of a level on the phone (Kit `ed-qm__level`): «‹ Menu rapido» (`back`) over the
// level's title («Altro», «Tutti gli slot»), which wraps and is never cut, and on the right
// «Riprendi», the menu's one High, small (`resume`): back to the game in one step from any level,
// without adding height. The desktop and the TV draw the same titles without it (`resume` false):
// their foot holds «Riprendi il gioco» (frames r06-g08-tutti-gli-slot-d, r06-g16-velocita-d).
import { ChevronLeft, Play } from '@lucide/vue'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Link } from '@/design-system/components/link'
import { useDsTexts } from '@/design-system/lib/texts'
import { QM_BACK, QM_BACK_ICON, QM_LEVEL, QM_RESUME, QM_TITLE, QM_TITLES } from './variants'

withDefaults(defineProps<{ title: string; titleId?: string; resume?: boolean }>(), { resume: true })
const emit = defineEmits<{ back: []; resume: [] }>()
const texts = useDsTexts()
</script>

<template>
  <div data-slot="ed-qm__level" :class="QM_LEVEL">
    <div data-slot="ed-qm__titles" :class="QM_TITLES">
      <Link :class="QM_BACK" @click="emit('back')"
        ><ChevronLeft :class="QM_BACK_ICON" aria-hidden="true" />{{ texts.padMenu }}</Link
      >
      <h2 :id="titleId" data-slot="ed-dialog__title" :class="QM_TITLE">{{ title }}</h2>
    </div>
    <Button
      v-if="resume"
      :emphasis="ButtonEmphasis.High"
      :size="ButtonSize.Small"
      :icon="Play"
      :aria-label="texts.qmResumeName"
      :class="QM_RESUME"
      @click="emit('resume')"
      >{{ texts.qmResume }}</Button
    >
  </div>
</template>
