<script setup lang="ts">
// E05 on the phone (Screens r09-e05-nessun-controller-p): no controller connected and no physical
// keyboard used (#118), so nothing to set: the EmptyState says to connect one, and where the touch
// controls can be edited (`touchEditable`: Settings' `touch.tedit` row open; #132) their row leads
// to the C06 editor under it. With the keyboard's keys shown (a computer) the overview has the
// keyboard instead (r09-e05-nessun-controller-d, ControlsOverview).
import { useI18n } from '@/i18n/typed'
import { Gamepad2 } from '@lucide/vue'
import { useShellJump } from '@/components/shell/useShellJump'
import { EmptyState, EmptyStateShape } from '@/design-system/components/empty-state'
import { List, ListItem, ListItemTrail } from '@/design-system/components/list'
import { SectionPage, SectionPageWidth } from '@/design-system/components/section-page'

defineProps<{
  /** The touch controls can be edited on this device: their row under the EmptyState. */
  touchEditable: boolean
  /** The way back's words on the phone («Impostazioni», r09-e05-nessun-controller-p), where the
   * page sits in Settings' scrolling column: it grows, no margins of its own. */
  back?: string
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
    :grow="back !== undefined"
    :back="back"
    @back="$emit('back')"
  >
    <EmptyState
      :shape="EmptyStateShape.Page"
      :icon="Gamepad2"
      :title="t('controls.e05.title')"
      :text="t('controls.e05.text')"
    />
    <List v-if="touchEditable && jump">
      <ListItem
        :title="t('controls.overview.touch')"
        :sub="t('controls.overview.touchSub')"
        :trail="ListItemTrail.Page"
        data-nav-initial
        @click="jump('touchEditor')"
      />
    </List>
  </SectionPage>
</template>
