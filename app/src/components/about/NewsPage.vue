<script setup lang="ts">
// `about.news` («Novità», Trello #209): what changed in each version, newest first, the one that
// runs marked. No frame draws it: a page under «Informazioni», of the Kit's parts, as the licences
// page. Quiet by design (owner, 2026-12-03): it is reached from its row and from X03's notice of a
// new version (the bell's dot), never shown by itself.
// Controller: the shell's nav scope; each line is focusable, so the d-pad steps through a long
// page, which scrolls with the focus; B goes back to «Informazioni» (`useNavSection`).
import { nextTick, onMounted, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Card } from '@/design-system/components/card'
import { EmptyState, EmptyStateShape } from '@/design-system/components/empty-state'
import { FieldNote } from '@/design-system/components/field'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { SectionPage } from '@/design-system/components/section-page'
import { focusInitial, useNavSection } from '@/nav'
import { isInstalled, newsLines } from './news'
import { useColumnNav } from './useColumnNav'
import { useNews } from './useNews'

const emit = defineEmits<{ close: [] }>()
const { t, locale } = useI18n()
const { notes, reading, version } = useNews()

const root = ref<HTMLElement | null>(null)
useNavSection(root, {
  back: () => {
    emit('close')
    return true
  },
})
useColumnNav(root)
onMounted(() => root.value && focusInitial(root.value))
// In TV the way back is not drawn (B is), so until the notes, or the note that they could not be
// read, are there nothing can take the focus.
watch(reading, async () => {
  await nextTick()
  if (root.value && !root.value.contains(document.activeElement)) focusInitial(root.value)
})
</script>

<template>
  <div ref="root" class="flex min-w-0 flex-col">
    <SectionPage
      as="div"
      grow
      :title="t('about.news.title')"
      :back="t('settings.pages.about.name')"
      @back="emit('close')"
    >
      <FieldNote v-if="reading">{{ t('about.reading') }}</FieldNote>
      <EmptyState
        v-else-if="!notes?.length"
        :shape="EmptyStateShape.Compact"
        :title="notes ? t('about.noNews') : t('about.newsFailed')"
        tabindex="0"
        data-ring
      />
      <LabelledBlock
        v-for="n in notes ?? []"
        :key="n.version"
        :title="t('about.news.version', { version: n.version })"
        :aside="isInstalled(n, version) ? t('about.news.installed') : undefined"
      >
        <Card>
          <!-- Not a flex column: a flex item loses its bullet. -->
          <ul
            class="m-0 list-disc pl-(--d-bullets-indent) text-(length:--d-body-fs) leading-(--d-body-lh) font-normal tv:font-book"
          >
            <li
              v-for="(line, i) in newsLines(n, locale)"
              :key="i"
              tabindex="0"
              data-ring
              class="py-(--d-bullets-line-y)"
            >
              {{ line }}
            </li>
          </ul>
        </Card>
      </LabelledBlock>
    </SectionPage>
  </div>
</template>
