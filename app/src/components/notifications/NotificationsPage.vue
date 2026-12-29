<script setup lang="ts">
// X03 on the phone (Ridisegno 2 · 14, package SCHERMATE.md «13», frames a13-006, a13-007,
// a13-011 … a13-014): a root of the Navigation, its title in the shell's bar, no way back (Back
// goes to the Library). check-check «Segna tutte come lette» and «…» at the bar's end (NoticeActions,
// handed to the shell as the page's action: the shell draws the component it is given), never at
// the end of the list. Its body is the list (`ed-notices`, NoticeList).
import { defineComponent, h, markRaw, useTemplateRef } from 'vue'
import { useI18n } from '@/i18n/typed'
import { SectionPage } from '@/design-system/components/section-page'
import { usePageAction } from '@/components/shell/usePageAction'
import NoticeActions from './NoticeActions.vue'
import NoticeList from './NoticeList.vue'
import { useNoticeRows } from './useNoticeRows'
import { NOTICE_PAGE } from './variants'

const { t } = useI18n()
const rows = useNoticeRows()
const list = useTemplateRef<InstanceType<typeof NoticeList>>('list')

// The shell's bar draws one component for a page (`bar` passed, unused here): the head's two
// actions on this page's rows.
const head = {
  menu: markRaw(
    defineComponent(
      () => () => h(NoticeActions, { rows, onChanged: () => list.value?.focusNearest() }),
      { inheritAttrs: false },
    ),
  ),
}
usePageAction(() => head)
</script>

<template>
  <SectionPage :title="t('notifications.title')">
    <div data-slot="ed-notices" :class="NOTICE_PAGE">
      <NoticeList ref="list" :rows />
    </div>
  </SectionPage>
</template>
