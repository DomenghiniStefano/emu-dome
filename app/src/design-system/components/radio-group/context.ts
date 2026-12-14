import type { InjectionKey, Ref } from 'vue'

// What a RadioGroup gives its items: the radios' shared name, the chosen value, the whole group off.
export interface RadioGroupContext {
  name: string
  model: Ref<string>
  disabled: Ref<boolean | undefined>
}
export const RadioGroupKey: InjectionKey<RadioGroupContext> = Symbol('radio-group')
