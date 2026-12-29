// X03's Lucide icons (Ridisegno 27): one per type of notification and one per action, shared by
// the bell's rows and the arriving banners, and the tone an arriving one's Banner takes. A new
// type or action fails the typecheck here.
import type { Component } from 'vue'
import {
  AudioLines,
  BookOpen,
  CircleX,
  CloudOff,
  Download,
  Gamepad2,
  GitCompareArrows,
  HardDrive,
  Library,
  Megaphone,
  MonitorX,
  RefreshCw,
  Settings,
  Smartphone,
  Upload,
} from '@lucide/vue'
import { BannerTone } from '@/design-system/components/banner'
import { NoticeTone, type NoticeAction, type NoticeIcon } from './notifications'

export const NOTICE_ICON: Record<NoticeIcon, Component> = {
  cloudOff: CloudOff,
  versions: GitCompareArrows,
  devices: Smartphone,
  library: Library,
  sync: RefreshCw,
  update: Download,
  // Ridisegno 2 · 14 (DS.md §4 «ListItem»): EmuDome's news, the megaphone.
  news: Megaphone,
  audio: AudioLines,
  video: MonitorX,
  controller: Gamepad2,
  data: HardDrive,
  upload: Upload,
  download: Download,
  settings: Settings,
  failed: CircleX,
}

export const NOTICE_ACTION_ICON: Record<NoticeAction, Component> = {
  retryPush: RefreshCw,
  chooseConflict: GitCompareArrows,
  update: Download,
  showLibrary: Library,
  readNews: BookOpen,
  audioSettings: Settings,
  audioLatency: Settings,
  videoSettings: Settings,
}

/** An arriving one's Banner tone: the Kit's Banner has neutral, warning and danger; an offer
 * (accent) and a fact (faint) are neutral. */
export const NOTICE_BANNER_TONE: Record<NoticeTone, BannerTone> = {
  [NoticeTone.Accent]: BannerTone.Neutral,
  [NoticeTone.Warning]: BannerTone.Warning,
  [NoticeTone.Danger]: BannerTone.Danger,
  [NoticeTone.Faint]: BannerTone.Neutral,
}
