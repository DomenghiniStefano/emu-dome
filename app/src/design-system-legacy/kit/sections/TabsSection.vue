<script setup lang="ts">
import { ref } from 'vue'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsSize,
  TabsTrigger,
} from '@/design-system-legacy/components/tabs'
import KitIssue from '@/design-system-legacy/kit/KitIssue.vue'
import KitSection from '@/design-system-legacy/kit/KitSection.vue'
import KitState from '@/design-system-legacy/kit/KitState.vue'
import { IssueStatus } from '@/design-system-legacy/kit/review'

const tab = ref('overview')
const large = ref('saves')
const pill = ref('saves')
const now = ref('overview')
const proposed = ref('overview')
</script>

<template>
  <KitSection title="Tabs">
    <KitState label="Default (tab, 32)">
      <Tabs v-model="tab">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="remap">Remap</TabsTrigger>
          <TabsTrigger value="sticks" disabled>Sticks</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" class="pt-legacy-12 text-legacy-ink-muted"
          >Overview panel</TabsContent
        >
        <TabsContent value="remap" class="pt-legacy-12 text-legacy-ink-muted"
          >Remap panel</TabsContent
        >
      </Tabs>
    </KitState>
    <KitState label="Large (tab-lg, 36)">
      <Tabs v-model="large" :size="TabsSize.Large">
        <TabsList>
          <TabsTrigger value="saves">Saves</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
          <TabsTrigger value="info">Information</TabsTrigger>
        </TabsList>
      </Tabs>
    </KitState>
    <KitState label="Large on the phone: underlined, touch height (44), sharing the width">
      <Tabs v-model="pill" :size="TabsSize.Large" data-density="touch" class="w-legacy-menu">
        <TabsList>
          <TabsTrigger value="saves">Saves</TabsTrigger>
          <TabsTrigger value="settings">Settings · 3</TabsTrigger>
          <TabsTrigger value="info">Information</TabsTrigger>
        </TabsList>
      </Tabs>
    </KitState>
    <template #review>
      <KitIssue
        title="Una tab disabilitata è uguale a una non scelta"
        :status="IssueStatus.Proposed"
      >
        TabsTrigger disabilitata cambia solo il cursore: «Sticks» qui sopra ha lo stesso grigio di
        «Remap». Col controller il passo la salta senza dire perché, col mouse sembra una tab che
        non risponde.
        <template #current>
          <Tabs v-model="now">
            <TabsList>
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="remap">Remap</TabsTrigger>
              <TabsTrigger value="sticks" disabled>Sticks</TabsTrigger>
            </TabsList>
          </Tabs>
        </template>
        <template #proposed>
          <Tabs v-model="proposed">
            <TabsList>
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="remap">Remap</TabsTrigger>
              <TabsTrigger value="sticks" disabled class="disabled:opacity-legacy-disabled">
                Sticks
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </template>
        <template #solution>
          disabled:opacity-disabled nella base di tabsTriggerVariants (tabs/variants.ts), come
          Button.
        </template>
      </KitIssue>
      <KitIssue title="Col focus la tab attiva perde la sua riga">
        La riga sotto la tab attiva è un box-shadow (shadow-tab). L'anello di focus (styles.css,
        :root[data-nav] :focus) imposta un altro box-shadow fuori dai layer e lo sostituisce: mentre
        la tab attiva ha il focus non si vede più quale sia la scelta. Per vederlo: premi una
        freccia e porta il focus su «Overview» qui sopra.
        <template #solution>
          La riga della tab attiva diventa un bordo inferiore o un pseudo-elemento
          (tabs/variants.ts), oppure l'anello di focus rinuncia al box-shadow (lo stesso problema
          tocca Rail e Swatch, vedi Button).
        </template>
      </KitIssue>
    </template>
  </KitSection>
</template>
