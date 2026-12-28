<script setup lang="ts">
// The Cloud as a place of its own in the shell, until the Settings tree shows its pages: the page
// (CloudSettingsPage) under its head, and in its place the page a row opened («Giochi su Google
// Drive», «Cosa sincronizzare», «Dispositivi», «Attività»). Back from one of those shows the page
// again with the focus on its row; from the page, the shell's back (`back`).
import { computed, nextTick, ref, type Component } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useFocusWhenLoaded } from '@/composables/useFocusWhenLoaded'
import { SectionPage } from '@/design-system/components/section-page'
import {
  SectionPageWidth,
  sectionPageVariants,
} from '@/design-system/components/section-page/variants'
import CloudActivityPage from './CloudActivityPage.vue'
import CloudDevicesPage from './CloudDevicesPage.vue'
import CloudGamesPage from './CloudGamesPage.vue'
import CloudSettingsPage, { type CloudPage } from './CloudSettingsPage.vue'
import CloudSyncPage from './CloudSyncPage.vue'
import { cloud, signInState } from './cloudState'

const emit = defineEmits<{ back: [] }>()
const { t } = useI18n()

const PAGES: Record<CloudPage, Component> = {
  games: CloudGamesPage,
  sync: CloudSyncPage,
  devices: CloudDevicesPage,
  activity: CloudActivityPage,
}
const open = ref<CloudPage | null>(null)
/** The row that opened the page shown: it takes the focus back. */
let row: Element | null = null

function show(page: CloudPage) {
  row = document.activeElement
  open.value = page
}
async function close() {
  open.value = null
  await nextTick()
  if (row instanceof HTMLElement) row.focus()
}

const root = ref<HTMLElement | null>(null)
// Once the sign-in is known, the page's first control takes the focus: «Accedi con Google», or
// the status card's marked action («Sincronizza ora»).
useFocusWhenLoaded(
  root,
  computed(
    () => cloud.status !== null && signInState(cloud.status, cloud.statusChecked) !== 'unknown',
  ),
)
</script>

<template>
  <!-- The pages grow with their content: this place gives them the margins and the scroll. -->
  <div ref="root" :class="[sectionPageVariants({ width: SectionPageWidth.Wide }), 'flex-1']">
    <!-- Kept while a page is open in its place: what it shows, its row and the focus on it. -->
    <SectionPage v-show="!open" as="div" grow :title="t('shell.cloud')" back @back="emit('back')">
      <CloudSettingsPage @open="show" />
    </SectionPage>
    <component :is="PAGES[open]" v-if="open" @close="close" />
  </div>
</template>
