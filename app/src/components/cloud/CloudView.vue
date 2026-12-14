<script setup lang="ts">
// The Cloud section (Trello #31, #190). Before the sign-in: what the sync does, «Accedi con
// Google» and how it works (CloudSignedOut). Signed in, one column and no tabs, nothing read from
// Drive to say how the saves stand, what the user needs to know first on top:
// - the head, «Cloud» and «Sincronizza ora» (CloudHeader);
// - the saves' status (CloudStatusCard): what is moving (which game, which of how many, how far,
//   «Annulla»), or how things stand («Salvataggi al sicuro», the last update and how many games,
//   the games waiting, the conflicts), with Google Drive and its folder and «Gestisci»
//   (CloudManage: the account, Esci, the folder, the space);
// - «Come funziona», closed until tapped (CloudHowFold);
// - when the saves move by themselves, in one line with «Modifica» to Settings › Cloud
//   (CloudSyncSummary);
// - the games, «Questo dispositivo» / «Su cloud» (CloudGames: the one read of Drive, shared),
//   which close the page.
// The status is the app's (cloudState.ts, kept up to date by `cloud://status`); it is read again
// when the section opens. While it is not known whether this device is signed in (no status yet,
// or a «signed out» the credential store has not confirmed), the section shows the loading line,
// never the invite to sign in (#403).
// Controller: the shell's nav scope; «Sincronizza ora» takes the first focus (`data-nav-initial`).
import { computed, onMounted, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useNavSection } from '@/nav'
import { SectionPage, SectionWidth } from '@/design-system-legacy/components/section-page'
import CloudFolderDialog from './CloudFolderDialog.vue'
import CloudGames from './CloudGames.vue'
import CloudHeader from './CloudHeader.vue'
import CloudHowFold from './CloudHowFold.vue'
import CloudLoading from './CloudLoading.vue'
import CloudManage from './CloudManage.vue'
import CloudSignedOut from './CloudSignedOut.vue'
import CloudStatusCard from './CloudStatusCard.vue'
import CloudSyncSummary from './CloudSyncSummary.vue'
import { cloud, doubtSignedOut, failCloud, gameTitle, loadStatus, signInState } from './cloudState'
import { useCloudAccount } from './useCloudAccount'
import { useCloudSync } from './useCloudSync'

const { t } = useI18n()
const status = computed(() => cloud.status)
/** Whether the sign-in is known: until it is, the section shows the loading (cloudState.ts). */
const signIn = computed(() => signInState(cloud.status, cloud.statusChecked))
const account = useCloudAccount()
const sync = useCloudSync()

/** «Gestisci»: the account, the folder and the space in a dialog. */
const managing = ref(false)
/** «Cambia cartella»: the folder question, asked again from «Gestisci». */
const changingFolder = ref(false)

function changeFolder() {
  managing.value = false
  changingFolder.value = true
}

async function signOut() {
  await account.signOut()
  if (!cloud.status?.signedIn) managing.value = false
}

const root = ref<HTMLElement | null>(null)
useNavSection(root, {})

onMounted(async () => {
  // A status held from before (a signed-out flag the backend had not checked yet) is not shown
  // as the invite: loading until the credential store answered.
  doubtSignedOut()
  try {
    await loadStatus()
  } catch (e) {
    failCloud(e)
  }
})
</script>

<template>
  <div ref="root" class="flex min-h-legacy-0 flex-1">
    <!-- The cards, the list and the signed-out points grow with the window (no empty band on a large one). -->
    <SectionPage as="main" class="flex-1" :width="SectionWidth.Full">
      <!-- Not known yet whether this device is signed in (#403): loading, never the invite. -->
      <CloudLoading
        v-if="status === null || signIn === 'unknown'"
        :text="t('cloud.pull.checking')"
      />
      <CloudSignedOut
        v-else-if="!status.signedIn"
        :status="status"
        :signing-in="account.signingIn.value"
        @sign-in="account.signIn"
      />
      <template v-else>
        <CloudHeader
          :syncing-now="sync.syncing.value"
          :busy="status.syncing"
          @sync-now="sync.syncNow"
        />
        <CloudStatusCard
          :status="status"
          :progress="cloud.progress"
          :title-of="gameTitle"
          :choosing="sync.choosingId.value"
          @choose="sync.choose"
          @cancel="sync.cancel"
          @manage="managing = true"
        />
        <CloudHowFold />
        <CloudSyncSummary />
        <CloudGames />
        <CloudManage
          v-if="managing"
          :status="status"
          :signing-out="account.signingOut.value"
          @close="managing = false"
          @sign-out="signOut"
          @change-folder="changeFolder"
        />
        <CloudFolderDialog v-if="changingFolder" changing @close="changingFolder = false" />
      </template>
    </SectionPage>
  </div>
</template>
