<script setup lang="ts">
// X03's rows (#386, mockup A): a notification with its game's cover and type icon, unread with its
// action, read with none, one about no game (the type's tile), and one whose action is running.
// The words come from the app's own texts (noticeView), so they read as in the app.
import type { Notification } from '@/emu'
import { useI18n } from '@/i18n/typed'
import NoticeRow from '@/components/notifications/NoticeRow.vue'
import { noticeView } from '@/components/notifications/notifications'
import KitSection from '@/design-system-legacy/kit/KitSection.vue'
import KitState from '@/design-system-legacy/kit/KitState.vue'
import { KitGroup } from '@/design-system-legacy/kit/review'
import { GBA } from '@/design-system-legacy/kit/features/library/mock'

const i18n = useI18n()
const game = GBA
const at = Date.now() - 12 * 60_000

const notSent: Notification = {
  id: 1,
  at,
  read: false,
  notice: { kind: 'savesNotUploaded', game: game.id, title: game.title },
}
const played: Notification = {
  id: 2,
  at,
  read: true,
  notice: {
    kind: 'playedElsewhere',
    game: game.id,
    title: game.title,
    device: 'Pixel 8',
    minutes: 40,
  },
}
const audio: Notification = { id: 3, at, read: false, notice: { kind: 'problem', part: 'audio' } }
</script>

<template>
  <KitSection title="Notification rows (X03)" :group="KitGroup.Game">
    <KitState label="Unread, with its game and «Riprova»">
      <div class="w-legacy-notifications max-w-full">
        <NoticeRow
          :n="notSent"
          :view="noticeView(notSent, i18n)"
          when="12 min"
          :cover="game"
          action="retryPush"
          :busy="false"
        />
      </div>
    </KitState>
    <KitState label="Read, no action">
      <div class="w-legacy-notifications max-w-full">
        <NoticeRow
          :n="played"
          :view="noticeView(played, i18n)"
          when="10:15"
          :cover="game"
          :action="null"
          :busy="false"
        />
      </div>
    </KitState>
    <KitState label="About no game: the type's tile; its action running">
      <div class="w-legacy-notifications max-w-full">
        <NoticeRow
          :n="audio"
          :view="noticeView(audio, i18n)"
          when="16:05"
          :cover="null"
          action="audioSettings"
          busy
        />
      </div>
    </KitState>
  </KitSection>
</template>
