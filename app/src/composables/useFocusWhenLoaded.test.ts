import { afterEach, describe, expect, it } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { useFocusWhenLoaded } from './useFocusWhenLoaded'

/** A section with a first focusable, its marked control, and the rail's current item outside it. */
function page() {
  document.body.innerHTML = `
    <nav><button id="rail" aria-current="page">Cloud</button></nav>
    <main><button id="first">Esci</button><button id="marked" data-nav-initial>Sincronizza ora</button></main>`
  return {
    root: ref(document.querySelector<HTMLElement>('main')),
    at: (id: string) => document.getElementById(id) as HTMLElement,
  }
}

const settle = async () => {
  await nextTick()
  await nextTick()
}

describe('useFocusWhenLoaded', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('focuses the marked control once the content is loaded', async () => {
    const { root, at } = page()
    const loaded = ref(false)
    at('rail').focus()
    effectScope().run(() => useFocusWhenLoaded(root, loaded))
    await settle()
    expect(document.activeElement).toBe(at('rail'))
    loaded.value = true
    await settle()
    expect(document.activeElement).toBe(at('marked'))
  })

  it('focuses it at once when the content was there already (a status read before)', async () => {
    const { root, at } = page()
    effectScope().run(() => useFocusWhenLoaded(root, ref(true)))
    await settle()
    expect(document.activeElement).toBe(at('marked'))
  })

  it('waits for the next load when the content went back to loading before it was drawn', async () => {
    const { root, at } = page()
    const loaded = ref(true)
    effectScope().run(() => useFocusWhenLoaded(root, loaded))
    loaded.value = false
    await settle()
    expect(document.activeElement).toBe(document.body)
    loaded.value = true
    await settle()
    expect(document.activeElement).toBe(at('marked'))
  })

  it('leaves a focus the user has moved, and acts only once', async () => {
    const { root, at } = page()
    const loaded = ref(false)
    effectScope().run(() => useFocusWhenLoaded(root, loaded))
    at('first').focus()
    loaded.value = true
    await settle()
    expect(document.activeElement).toBe(at('first'))
    loaded.value = false
    await settle()
    at('rail').focus()
    loaded.value = true
    await settle()
    expect(document.activeElement).toBe(at('rail'))
  })
})
