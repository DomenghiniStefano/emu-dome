// X03's Lucide icons (Ridisegno 27): one per type of notification and one per action, shared by
// the bell's rows and the arriving banners. A new type or action fails the typecheck here.
import type { Component } from 'vue'
import {
  AudioLines,
  BookOpen,
  CloudOff,
  Download,
  Gamepad2,
  GitCompareArrows,
  HardDrive,
  Library,
  MonitorX,
  RefreshCw,
  Settings,
  Smartphone,
  Sparkles,
} from '@lucide/vue'
import type { NoticeAction, NoticeIcon } from './notifications'

export const NOTICE_ICON: Record<NoticeIcon, Component> = {
  cloudOff: CloudOff,
  versions: GitCompareArrows,
  devices: Smartphone,
  library: Library,
  sync: RefreshCw,
  update: Download,
  news: Sparkles,
  audio: AudioLines,
  video: MonitorX,
  controller: Gamepad2,
  data: HardDrive,
}

export const NOTICE_ACTION_ICON: Record<NoticeAction, Component> = {
  retryPush: RefreshCw,
  chooseConflict: GitCompareArrows,
  update: Download,
  showLibrary: Library,
  readNews: BookOpen,
  audioSettings: Settings,
  videoSettings: Settings,
}
