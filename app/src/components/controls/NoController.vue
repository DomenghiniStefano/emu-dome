<script setup lang="ts">
// E05 on the phone (package a09-000): no controller connected and no physical keyboard used
// (#118), so nothing to set: the EmptyState with Domì and the controller (`ed-illo--controller
// ed-illo--xl`) says to connect one, and where the touch controls can be edited (`touchEditable`:
// Settings' `touch.tedit` row open; #132) «Usa i controlli touch» leads to Settings › Controlli
// touch (route.ts `touchSettings`: the page, its editor's row lit). With the keyboard's keys shown (a
// computer) the hub has the keyboard instead (a09-001, ControlsOverview).
import { useI18n } from '@/i18n/typed'
import { useShellJump } from '@/components/shell/useShellJump'
import {
  EmptyState,
  EmptyStateShape,
  IlloScene,
  IlloSize,
} from '@/design-system/components/empty-state'
import { List, ListItem, ListItemTrail } from '@/design-system/components/list'
import { SectionPage, SectionPageWidth } from '@/design-system/components/section-page'

defineProps<{
  /** The touch controls can be edited on this device: their row under the EmptyState. */
  touchEditable: boolean
  /** An inner page of Settings on the phone (a09-000), where the page sits in Settings'
   * scrolling column: it grows, no margins of its own. */
  back?: boolean
}>()
defineEmits<{ back: [] }>()
const { t } = useI18n()
const jump = useShellJump()
</script>

<template>
  <SectionPage
    as="div"
    :width="SectionPageWidth.Wide"
    :title="t('shell.controls')"
    :lead="t('controls.lead.pad')"
    :grow="back"
    :back="back"
    @back="$emit('back')"
  >
    <EmptyState
      :shape="EmptyStateShape.Page"
      :illo="IlloScene.Controller"
      :illo-size="IlloSize.Xl"
      :title="t('controls.e05.title')"
      :text="t('controls.e05.text')"
    />
    <List v-if="touchEditable && jump">
      <ListItem
        :title="t('controls.e05.touch')"
        :sub="t('controls.e05.touchSub')"
        :trail="ListItemTrail.Page"
        data-nav-initial
        data-nav-still
        @click="jump('touchSettings')"
      />
    </List>
  </SectionPage>
</template>
