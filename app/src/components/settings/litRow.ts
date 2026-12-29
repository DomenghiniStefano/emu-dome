// The row a search result (or X01) opened, ringed by SettingRow wherever it is drawn: on Settings'
// own pages and on the views it hosts, whose rows it does not render itself.
import type { InjectionKey, Ref } from 'vue'
import type { SettingKey } from '@/emu'

export const LIT_ROW: InjectionKey<Readonly<Ref<SettingKey | null>>> = Symbol('litRow')
