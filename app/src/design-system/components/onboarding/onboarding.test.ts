import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import OnboardingLayout from './OnboardingLayout.vue'
import Splash from './Splash.vue'
import { SETUP_SCENES, SHOW_SCENES } from './onbScenes'
import { fillScene, marks, onbClass, onbSceneHeight } from './onboarding'
import { WAKE_MS } from '@/design-system/brand/domiWake'
import { OnbForm, SPLASH_MIN_MS, SetupScene, ShowScene, SplashForm } from './variants'

const kids = (el: Element) => [...el.children].map(e => e.getAttribute('data-slot') ?? e.className)

describe('the first run, pure parts', () => {
  it('fills the words escaped, the covers given, drops a missing picture', () => {
    const m = '<b>{{library}}</b><img alt="" src="{{cover:0}}"><img alt="" src="{{cover:1}}">'
    expect(fillScene(m, { words: { library: '<Libreria>' }, covers: ['a.png'] })).toBe(
      '<b>&#60;Libreria&#62;</b><img alt="" src="a.png">',
    )
    // A `$&` / `$'` in an address stays as written (not a replacement pattern).
    expect(fillScene('<img src="{{cover:0}}">', { covers: ["a$&b$'.png"] })).toBe(
      '<img src="a$&#38;b$&#39;.png">',
    )
  })

  it('every scene the package draws for the phone, with its words named', () => {
    for (const s of Object.values(ShowScene)) expect(SHOW_SCENES[s].p).toBeTruthy()
    for (const s of Object.values(SetupScene))
      if (s !== SetupScene.Search) expect(SETUP_SCENES[s].p).toBeTruthy()
    expect(SHOW_SCENES.find.p).toContain('{{library}}')
    expect(SHOW_SCENES.play.d).toContain('{{speed}}')
    expect(JSON.stringify([SHOW_SCENES, SETUP_SCENES])).not.toMatch(/data-to|Libreria|Velocità/)
  })

  it('the progress: one dot lit; the setup marks the passed steps, all past the last', () => {
    expect(marks(true, 2, 4)).toEqual([undefined, 'is-on', undefined, undefined])
    expect(marks(false, 2, 3)).toEqual(['is-done', 'is-on', undefined])
    expect(marks(false, 4, 3)).toEqual(['is-done', 'is-done', 'is-done'])
  })

  it("the phone's setup scene takes the package's height per scene, a given one wins", () => {
    expect(onbSceneHeight(OnbForm.Phone, SetupScene.Empty)).toBe(472)
    expect(onbSceneHeight(OnbForm.Phone, SetupScene.Found)).toBe(248)
    expect(onbSceneHeight(OnbForm.Phone, SetupScene.ReadyNoGames)).toBe(462)
    expect(onbSceneHeight(OnbForm.Phone, SetupScene.Saves)).toBeUndefined()
    expect(onbSceneHeight(OnbForm.Phone, ShowScene.Find)).toBeUndefined()
    expect(onbSceneHeight(OnbForm.Desktop, SetupScene.Empty)).toBeUndefined()
    expect(onbSceneHeight(OnbForm.Phone, SetupScene.Empty, 300)).toBe(300)
    // On its side: the phone's drawings the window would cut, not the scene with its own drawing.
    expect(onbSceneHeight(OnbForm.Landscape, SetupScene.Empty)).toBe(472)
    expect(onbSceneHeight(OnbForm.Landscape, SetupScene.PadWaiting)).toBe(470)
    expect(onbSceneHeight(OnbForm.Landscape, SetupScene.Ready)).toBe(504)
    expect(onbSceneHeight(OnbForm.Landscape, SetupScene.Found)).toBeUndefined()
    expect(onbSceneHeight(OnbForm.Landscape, SetupScene.Saves)).toBeUndefined()
  })

  it('the root names its act and its setup page', () => {
    expect(onbClass(OnbForm.Desktop, ShowScene.Play)).toEqual([
      'ed-onb',
      'ed-onb--d',
      'ed-onb--show',
    ])
    expect(onbClass(OnbForm.Phone, SetupScene.PadTest)).toEqual([
      'ed-onb',
      'ed-onb--p',
      'ed-onb--setup',
      'cs-pag',
      'cs-pag--pad',
    ])
  })
})

describe('OnboardingLayout', () => {
  const slots = {
    back: () => h('button', 'Indietro'),
    default: () => h('h1', { id: 't' }, 'I tuoi giochi'),
    foot: () => h('button', 'Continua'),
  }

  it('phone: bar, main (scene then body), foot; the scene hidden, the words put in', () => {
    const w = mount(OnboardingLayout, {
      props: {
        scene: ShowScene.Find,
        step: 2,
        stepsLabel: 'Presentazione, 2 di 4',
        labelledby: 't',
        words: { library: 'Libreria' },
      },
      slots,
    })
    const root = w.element
    expect(kids(root)).toEqual(['ed-onb__bar', 'ed-onb__main', 'ed-onb__foot'])
    const main = root.querySelector('main')!
    expect(main.getAttribute('aria-labelledby')).toBe('t')
    expect(kids(main)).toEqual(['ed-onb__scene', 'ed-onb__body ed-enter-page'])
    const scene = main.firstElementChild!
    expect(scene.getAttribute('aria-hidden')).toBe('true')
    expect(scene.querySelector('.ed-onb-find__h')?.textContent).toBe('Libreria')
    const dots = root.querySelector('.ed-onb__dots')!
    expect(dots.getAttribute('aria-label')).toBe('Presentazione, 2 di 4')
    expect(dots.children[1].className).toBe('is-on')
    w.unmount()
  })

  it('landscape: the corner, the scene beside the column; computer: the haze, the corner, the column, the scene, Indietro first in the foot', () => {
    const corner = () => h('button', 'Lingua')
    const p = mount(OnboardingLayout, {
      props: { scene: ShowScene.Welcome, step: 1 },
      slots: { ...slots, corner },
    })
    expect(p.element.querySelector('.ed-onb__bar > .ed-onb__corner')?.textContent).toBe('Lingua')
    p.unmount()
    const l = mount(OnboardingLayout, {
      props: { form: OnbForm.Landscape, scene: ShowScene.Play, step: 4 },
      slots: { ...slots, corner },
    })
    expect(kids(l.element)).toEqual([
      'ed-onb__corner',
      'ed-onb__bar',
      'ed-onb__scene',
      'ed-onb__col',
    ])
    expect(l.element.querySelector('.ed-onb__bar .ed-onb__corner')).toBeNull()
    l.unmount()
    const d = mount(OnboardingLayout, {
      props: { form: OnbForm.Desktop, scene: SetupScene.Empty, step: 1 },
      slots: { ...slots, corner },
    })
    expect(kids(d.element)).toEqual(['ed-haze', 'ed-onb__corner', 'ed-onb__col', 'ed-onb__scene'])
    expect(d.element.querySelector('.ed-onb__bar button')).toBeNull()
    // a01-121: Indietro first in the foot, the other actions together at its end.
    const foot = d.element.querySelector('.ed-onb__foot')!
    expect([...foot.children].map(e => e.textContent)).toEqual(['Indietro', 'Continua'])
    expect(foot.lastElementChild!.className).toBe('ed-onb__acts')
    expect(d.element.querySelector('.ed-onb__segs')?.getAttribute('aria-hidden')).toBe('true')
    d.unmount()
  })

  it('the phone bar keeps its empty start without a back; the search is the Scan stage; still', () => {
    const w = mount(OnboardingLayout, { props: { scene: SetupScene.Search, step: 1, still: true } })
    expect(w.element.querySelector('.ed-onb__bar')!.firstElementChild!.tagName).toBe('SPAN')
    expect(
      w.element.querySelector('.ed-onb__scene > .ed-scan.cs-scan.is-still > .ed-scan__stage'),
    ).not.toBeNull()
    w.unmount()
    const s = mount(OnboardingLayout, {
      props: { scene: SetupScene.Ready, step: 4, still: true, sceneHeight: 504 },
    })
    expect(s.element.querySelector('.ed-onb__scene > .cs.is-still')).not.toBeNull()
    expect(
      (s.element.querySelector('.ed-onb__scene') as HTMLElement).style.getPropertyValue(
        '--ed-onb-h',
      ),
    ).toBe('504px')
    s.unmount()
  })
})

describe('OnboardingScene', () => {
  it('the welcome stays over once done: closing the language sheet does not redraw it', async () => {
    const w = mount(OnboardingLayout, { props: { scene: ShowScene.Welcome, step: 1 } })
    const scene = () => w.element.querySelector('.ed-onb__scene')!.firstElementChild!
    await w.setProps({ done: true })
    const drawn = scene()
    expect(drawn.classList.contains('is-done')).toBe(true)
    await w.setProps({ done: false })
    expect(scene()).toBe(drawn)
    // Another scene and back: the act plays again.
    await w.setProps({ scene: ShowScene.Find })
    await w.setProps({ scene: ShowScene.Welcome })
    expect(scene().classList.contains('is-done')).toBe(false)
    w.unmount()
  })
})

describe('Splash', () => {
  afterEach(() => vi.useRealTimers())

  it('its layout class, named as an image, Domì waking in its body, done when he is awake', () => {
    vi.useFakeTimers()
    const w = mount(Splash, { props: { form: SplashForm.Tv } })
    const root = w.element as HTMLElement
    expect(root.className).toBe('ed-splash ed-splash--t')
    expect(root.getAttribute('role')).toBe('img')
    expect(root.getAttribute('aria-label')).toBe('EmuDome')
    const figure = () => root.querySelector('.ed-splash__body [data-p="fig"]')!
    const asleep = figure().getAttribute('transform')
    vi.advanceTimersByTime(3100) // in the air
    expect(figure().getAttribute('transform')).not.toBe(asleep)
    vi.advanceTimersByTime(WAKE_MS - 3100 - 100)
    expect(w.emitted('done')).toBeUndefined()
    vi.advanceTimersByTime(200)
    expect(w.emitted('done')).toHaveLength(1)
    w.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('taken away mid-wake (a game opened at startup) leaves nothing running and says nothing', () => {
    vi.useFakeTimers()
    const w = mount(Splash)
    vi.advanceTimersByTime(1000)
    w.unmount()
    expect(vi.getTimerCount()).toBe(0)
    expect(w.emitted('done')).toBeUndefined()
  })

  it('ends with his awakening, not with the clock: a held-up start is not cut', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    let next: FrameRequestCallback = () => {}
    vi.stubGlobal('requestAnimationFrame', (tick: FrameRequestCallback) => ((next = tick), 1))
    const w = mount(Splash)
    // The clock goes far past the awakening, with one late frame only.
    vi.advanceTimersByTime(3 * WAKE_MS)
    next(performance.now() + 3 * WAKE_MS)
    expect(w.emitted('done')).toBeUndefined()
    let now = performance.now() + 3 * WAKE_MS
    for (let i = 0; i < WAKE_MS / 50; i++) next((now += 50))
    expect(w.emitted('done')).toHaveLength(1)
    w.unmount()
    vi.unstubAllGlobals()
  })

  it('with reduced motion he is already awake, nothing moves and it ends sooner', () => {
    vi.useFakeTimers()
    document.documentElement.dataset.motion = 'reduce'
    const w = mount(Splash)
    expect(w.element.querySelector('[data-p="eyes"]')!.getAttribute('opacity')).toBe('1.000')
    expect(vi.getTimerCount()).toBe(1) // the end only: no frame asked for
    vi.advanceTimersByTime(SPLASH_MIN_MS - 1)
    expect(w.emitted('done')).toBeUndefined()
    vi.advanceTimersByTime(1)
    expect(w.emitted('done')).toHaveLength(1)
    w.unmount()
    delete document.documentElement.dataset.motion
  })
})
