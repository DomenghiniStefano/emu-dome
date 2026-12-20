<script setup lang="ts">
// The Settings' categories on the phone, upright and on its side (Screens r11 «Impostazioni» -p,
// -l): the search, «In primo piano», then a block per group with a row per page (its changed
// count, the chevron); a row opens its page in the list's place. The desk and TV have the SideNav.
import { useI18n } from '@/i18n/typed'
import { Badge } from '@/design-system/components/badge'
import { Input, InputType } from '@/design-system/components/input'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List, ListItem, ListItemTrail } from '@/design-system/components/list'
import { useDsTexts } from '@/design-system/lib/texts'
import { msg } from '@/lib/settingsModel'
import type { NavGroup, NavPage } from './settingsNav'

defineProps<{
  groups: NavGroup[]
  /** The page last open: the focus comes back to its row. */
  page: string
  label: (page: NavPage) => string
  changedOn: (page: string) => number
}>()
const query = defineModel<string>('query', { required: true })
const emit = defineEmits<{ pick: [page: string] }>()
const { t } = useI18n()
const texts = useDsTexts()
</script>

<template>
  <Input
    v-model="query"
    :type="InputType.Search"
    :placeholder="t('settingsUi.searchPlaceholder')"
    :aria-label="t('settingsUi.searchPlaceholder')"
  />
  <template v-for="g in groups" :key="g.id ?? ''">
    <List v-if="g.id === null">
      <ListItem
        v-for="p in g.pages"
        :key="p.id"
        :title="label(p)"
        :trail="ListItemTrail.Page"
        :aria-current="p.id === page ? 'page' : undefined"
        @click="emit('pick', p.id)"
      />
    </List>
    <LabelledBlock v-else :title="t(msg.group(g.id))">
      <List>
        <ListItem
          v-for="p in g.pages"
          :key="p.id"
          :title="label(p)"
          :sub="p.soon ? texts.bindSoon : undefined"
          :trail="ListItemTrail.Page"
          :aria-current="p.id === page ? 'page' : undefined"
          @click="emit('pick', p.id)"
        >
          <template v-if="changedOn(p.id) > 0" #trail>
            <Badge :count="changedOn(p.id)" />
          </template>
        </ListItem>
      </List>
    </LabelledBlock>
  </template>
</template>
