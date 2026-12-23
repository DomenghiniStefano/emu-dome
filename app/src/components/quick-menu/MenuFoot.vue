<script setup lang="ts">
// The foot of the desktop's and the TV's quick menu (frames r06-g07-menu-rapido-d / -t and every
// level): «Chiudi il gioco» (Medium: closing saves by itself, the close question decides the rest),
// in the middle the keys of the input in use (the first level: the search; a level: back; TV adds
// A «Scegli») or, while a save or a load made here can be undone, its line with the undo, then
// «Riprendi il gioco», the menu's one High, with its key, where the focus starts.
import { computed } from 'vue'
import { Play, Power, Undo2 } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { inputMode } from '@/lib/inputMode'
import { uiMode } from '@/composables/useUiMode'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { ButtonBar, ButtonHint, ButtonBarForm } from '@/design-system/components/buttonbar'
import { Kbd, KbdShape, KbdTone } from '@/design-system/components/kbd'
import { QuickMenuFoot, QuickMenuStatus } from '@/design-system/components/quick-menu'
import { backKeyLabel, searchKeyLabels } from './hints'
import { FocusMark } from './view'

const props = defineProps<{
  /** A level: the hint says «Indietro» in place of the search. */
  level?: boolean
  /** The line of a save or a load that can be undone, else null; its undo's name. */
  status: { text: string; undo: string; busy: boolean } | null
  /** The keys are said by the bar over the game (TV's side panel, frame
   * r06-g09-schermi-e-immagine-t): the middle stays, empty. */
  overlaid?: boolean
}>()
const emit = defineEmits<{ close: []; resume: []; undo: [] }>()

const { t } = useI18n()

const controller = computed(() => inputMode.value === 'controller')
const shape = computed(() => (controller.value ? KbdShape.Face : KbdShape.Key))
const backKey = computed(() => {
  const key = backKeyLabel(inputMode.value)
  return key ? t(key) : null
})
/** The first level: the search's keys; a level: the back key («Esc / B Indietro»). */
const hintKeys = computed(() =>
  props.level
    ? backKey.value
      ? [backKey.value]
      : []
    : searchKeyLabels(inputMode.value).map(k => t(k)),
)
const resumeMarks = { [FocusMark.Resume]: '', 'data-nav-initial': '' }
</script>

<template>
  <QuickMenuFoot>
    <Button :icon="Power" @click="emit('close')">{{ t('qm.close') }}</Button>
    <QuickMenuStatus v-if="status" :text="status.text">
      <Button
        :emphasis="ButtonEmphasis.Low"
        :size="ButtonSize.Small"
        :icon="Undo2"
        :busy="status.busy"
        @click="emit('undo')"
        >{{ status.undo }}</Button
      >
    </QuickMenuStatus>
    <ButtonBar v-else :label="t('tv.hint.keys')" :form="ButtonBarForm.Row">
      <ButtonHint v-if="controller && uiMode.tv && !overlaid"
        ><Kbd :shape="KbdShape.Face">{{ t('controls.button.a') }}</Kbd
        ><span>{{ t('tv.hint.choose') }}</span></ButtonHint
      >
      <ButtonHint v-if="hintKeys.length && !overlaid"
        ><Kbd v-for="k in hintKeys" :key="k" :shape="shape">{{ k }}</Kbd
        ><span>{{ level ? t('tv.hint.back') : t('tv.hint.search') }}</span></ButtonHint
      >
    </ButtonBar>
    <Button
      v-bind="resumeMarks"
      :emphasis="ButtonEmphasis.High"
      :icon="Play"
      @click="emit('resume')"
      >{{ t('qm.resume')
      }}<Kbd v-if="backKey && !level" :shape="shape" :tone="KbdTone.OnAccent">{{
        backKey
      }}</Kbd></Button
    >
  </QuickMenuFoot>
</template>
