<script setup lang="ts">
// `about.news` («Novità», Trello #209): what changed in each version, newest first, the one that
// runs marked; a functional placeholder in the licences page's form (the Settings page's place,
// the way back to «Informazioni» first). Quiet by design (owner, 2026-12-03): it is reached from
// its row and from X03's notice of a new version, never shown by itself.
// Controller: the shell's nav scope; each line is focusable, so the d-pad steps through a long
// page, which scrolls with the focus; B goes back to «Informazioni» (`useNavSection`).
import { onMounted, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ChevronLeft } from '@lucide/vue'
import { Badge, BadgeVariant } from '@/design-system-legacy/components/badge'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Card } from '@/design-system-legacy/components/card'
import { Heading, HeadingVariant } from '@/design-system-legacy/components/heading'
import { focusInitial, useNavSection } from '@/nav'
import { isInstalled, newsLines } from './news'
import { useNews } from './useNews'

const emit = defineEmits<{ close: [] }>()
const { t, locale } = useI18n()
const { notes, version } = useNews()

const root = ref<HTMLElement | null>(null)
useNavSection(root, {
  back: () => {
    emit('close')
    return true
  },
})
onMounted(() => root.value && focusInitial(root.value))
</script>

<template>
  <div ref="root" class="flex flex-col gap-legacy-8">
    <Button
      :variant="ButtonVariant.Text"
      :size="ButtonSize.Bare"
      class="self-start"
      data-nav-initial
      @click="emit('close')"
    >
      <ChevronLeft :size="16" :stroke-width="1.75" aria-hidden="true" />
      {{ t('settings.pages.about.name') }}
    </Button>

    <Heading>{{ t('about.news.title') }}</Heading>
    <Card v-for="n in notes" :key="n.version" class="gap-legacy-8">
      <div class="flex items-center gap-legacy-8">
        <Heading :variant="HeadingVariant.Overline" as="h3">
          {{ t('about.news.version', { version: n.version }) }}
        </Heading>
        <Badge v-if="isInstalled(n, version)" :variant="BadgeVariant.Quiet">
          {{ t('about.news.installed') }}
        </Badge>
      </div>
      <!-- Not a flex column: a flex item loses its bullet. -->
      <ul class="m-legacy-0 list-disc pl-legacy-16">
        <li v-for="(line, i) in newsLines(n, locale)" :key="i" tabindex="0" class="py-legacy-2">
          {{ line }}
        </li>
      </ul>
    </Card>
  </div>
</template>
