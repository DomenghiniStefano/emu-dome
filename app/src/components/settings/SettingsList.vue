<script setup lang="ts">
// The Settings' categories on the phone, upright and on its side (Screens r11 «Impostazioni» -p,
// -l): Cloud and «Impostazioni più usate», then a block per group with a row per page (its changed
// count under the name, ModCount, the chevron; «Avanzate» its line, a11-000); a row opens its page
// in the list's place. The search field over it is the host's
// (SettingsView), kept mounted while the list turns into the results. The desk and TV have the
// SideNav. The current page's row is the list's first focus (`data-nav-initial`), never the search
// field above it: a field focused on the phone opens the keyboard.
import { computed } from 'vue'
import { Cloud } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List, ListItem, ListItemTrail } from '@/design-system/components/list'
import { ModCount } from '@/design-system/components/setting-row'
import { CLOUD_ICONS } from '@/design-system/components/cloud-status'
import { useDsTexts } from '@/design-system/lib/texts'
import { msg } from '@/lib/settingsModel'
import { cloudStateOf } from '@/components/cloud/cloud'
import { cloud } from '@/components/cloud/cloudState'
import { CLOUD_PAGE } from '@/components/shell/route'
import type { NavGroup, NavPage } from './settingsNav'

defineProps<{
  groups: NavGroup[]
  /** The page last open: the focus comes back to its row. */
  page: string
  label: (page: NavPage) => string
  changedOn: (page: string) => number
  /** Under Cloud's name: its state (useCloudNavLine), none before the sign-in. */
  cloudLine?: string
}>()
const emit = defineEmits<{ pick: [page: string] }>()
const { t, te } = useI18n()
const texts = useDsTexts()
// The Cloud row's icon (a11-000): its state's, a plain cloud before the sign-in.
const cloudIcon = computed(() => {
  const state = cloudStateOf(cloud.status, cloud.progress)
  return state ? CLOUD_ICONS[state] : Cloud
})
</script>

<template>
  <!-- r11 «Impostazioni» -p / -l: the list and the groups 24 apart (the page's own gap above). -->
  <div class="flex flex-col gap-6">
    <template v-for="g in groups" :key="g.id ?? ''">
      <List v-if="g.id === null">
        <ListItem
          v-for="p in g.pages"
          :key="p.id"
          :title="label(p)"
          :sub="p.id === CLOUD_PAGE ? cloudLine : undefined"
          :icon="p.id === CLOUD_PAGE ? cloudIcon : undefined"
          :trail="ListItemTrail.Page"
          :aria-current="p.id === page ? 'page' : undefined"
          :data-nav-initial="p.id === page ? '' : undefined"
          @click="emit('pick', p.id)"
        />
      </List>
      <LabelledBlock v-else :title="t(msg.group(g.id))">
        <List>
          <ListItem
            v-for="p in g.pages"
            :key="p.id"
            :title="label(p)"
            :sub="
              p.soon
                ? texts.bindSoon
                : p.pages && te(msg.groupSub(p.id))
                  ? t(msg.groupSub(p.id))
                  : undefined
            "
            :trail="ListItemTrail.Page"
            :aria-current="p.id === page ? 'page' : undefined"
            :data-nav-initial="p.id === page ? '' : undefined"
            @click="emit('pick', p.id)"
          >
            <!-- «● 2 modificate» under the name, as the SideNav's (DS.md «ed-modcount»). -->
            <template v-if="changedOn(p.id) > 0" #below>
              <ModCount :count="changedOn(p.id)" />
            </template>
          </ListItem>
        </List>
      </LabelledBlock>
    </template>
  </div>
</template>
