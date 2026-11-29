<script setup lang="ts">
// The Cloud section (Trello #31). Before the sign-in: what the sync does and «Accedi con Google»
// (CloudSignedOut). Signed in, one column and no tabs: the head with the account and EmuDome's
// folder on Drive (CloudHeader: Esci, Cambia cartella, Rinomina, Apri in Google Drive), the one
// status line (CloudStatusCard: what is moving and how far, with its X, or how things stand, and
// «Sincronizza ora»), the games on Drive (CloudGames), and two quiet links: the sync settings
// (Settings › Cloud: what and when) and «Come funziona».
// The status is the app's (cloudState.ts, kept up to date by `cloud://status`); it is read again
// when the section opens.
// Controller: the shell's nav scope; «Sincronizza ora» takes the first focus (`data-nav-initial`).
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { CircleHelp, SlidersHorizontal } from '@lucide/vue'
import { useNavSection } from '@/nav'
import { Button, ButtonSize, ButtonVariant } from '@/design-system/components/button'
import { SectionPage, SectionWidth } from '@/design-system/components/section-page'
import { useShellJump } from '@/components/shell/useShellJump'
import CloudFolderDialog from './CloudFolderDialog.vue'
import CloudGames from './CloudGames.vue'
import CloudHeader from './CloudHeader.vue'
import CloudHow from './CloudHow.vue'
import CloudSignedOut from './CloudSignedOut.vue'
import CloudStatusCard from './CloudStatusCard.vue'
import { cloud, failCloud, gameTitle, loadStatus } from './cloudState'
import { useCloudAccount } from './useCloudAccount'
import { useCloudSync } from './useCloudSync'

const { t } = useI18n()
const status = computed(() => cloud.status)
const account = useCloudAccount()
const sync = useCloudSync()
const jump = useShellJump()

/** «Cambia cartella»: the folder question, asked again from here. */
const changingFolder = ref(false)
/** «Come funziona»: its few lines in a dialog. */
const howOpen = ref(false)

const root = ref<HTMLElement | null>(null)
useNavSection(root, {})

onMounted(async () => {
  try {
    await loadStatus()
  } catch (e) {
    failCloud(e)
  }
})
</script>

<template>
  <div ref="root" class="flex min-h-0 flex-1">
    <!-- Signed in, the card and the list grow with the window (no empty band on a large one). -->
    <SectionPage
      v-if="status"
      as="main"
      class="flex-1"
      :width="status.signedIn ? SectionWidth.Full : SectionWidth.Page"
    >
      <CloudSignedOut
        v-if="!status.signedIn"
        :status="status"
        :signing-in="account.signingIn.value"
        @sign-in="account.signIn"
      />
      <template v-else>
        <CloudHeader
          :account="status.account"
          :folder="status.folder"
          :opens-links="status.opensLinks"
          :signing-out="account.signingOut.value"
          @sign-out="account.signOut"
          @change-folder="changingFolder = true"
        />
        <CloudStatusCard
          :status="status"
          :progress="cloud.progress"
          :title-of="gameTitle"
          :syncing-now="sync.syncing.value"
          @sync-now="sync.syncNow"
          @choose="sync.choose"
          @cancel="sync.cancel"
        />
        <CloudGames />
        <div class="flex flex-wrap items-center gap-x-16 gap-y-4">
          <Button
            v-if="jump"
            :variant="ButtonVariant.Link"
            :size="ButtonSize.Text"
            :icon="SlidersHorizontal"
            @click="jump('syncSettings')"
          >
            {{ t('cloud.links.settings') }}
          </Button>
          <Button
            :variant="ButtonVariant.Link"
            :size="ButtonSize.Text"
            :icon="CircleHelp"
            @click="howOpen = true"
          >
            {{ t('cloud.links.how') }}
          </Button>
        </div>
        <CloudFolderDialog v-if="changingFolder" changing @close="changingFolder = false" />
        <CloudHow v-if="howOpen" @close="howOpen = false" />
      </template>
    </SectionPage>
  </div>
</template>
