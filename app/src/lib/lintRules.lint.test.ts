// @vitest-environment node
// The project's own ESLint rules (app/eslint.config.js), each seen failing on its fixture: every
// refused line is refused, every allowed one passes. One file and one ESLint for all of them: the
// first lint loads the parsers, the plugins and the whole config (about 2 s alone, over 60 s on a
// machine short of CPU and memory, Trello #193), and each test file would pay it again in its own
// worker. No rule here needs type information, so nothing builds a TypeScript program.
import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

const eslint = new ESLint()

/** How many messages containing `marker` ESLint gives for `code` as the file `filePath`. */
async function refusedBy(marker: string, code: string, filePath: string): Promise<number> {
  const [result] = await eslint.lintText(code, { filePath })
  return result!.messages.filter(m => m.message.includes(marker)).length
}

// The limit only stops a hang: the first lint is slow on a loaded machine (above).
const HANG = { timeout: 180_000 }

describe('no dropped emu call (DROPPED_EMU_CALL)', HANG, () => {
  const refused = (code: string) =>
    refusedBy(
      'report() / ignore()',
      `import { emu } from '@/emu'\n${code}\n`,
      'src/lib/lint-fixture.ts',
    )

  it('refuses `void emu.x()` and a bare `emu.x()` statement, nested commands too', async () => {
    expect(await refused('void emu.setPaused(true)')).toBe(1)
    expect(await refused('void emu.controls.watch(false)')).toBe(1)
    expect(await refused('emu.saveState(1)')).toBe(1)
    expect(await refused('emu.settings.reset("a.b", { level: "global" })')).toBe(1)
  })

  it('allows an awaited call, a handled one and one handed to report', async () => {
    expect(await refused('export async function f() { await emu.setPaused(true) }')).toBe(0)
    expect(await refused('void emu.rewind(true).catch(() => {})')).toBe(0)
    expect(
      await refused('declare function report(p: Promise<unknown>): void\nreport(emu.stats())'),
    ).toBe(0)
    expect(await refused('export const p = emu.stats()')).toBe(0)
  })
})

describe('design system boundary (DESIGN_SYSTEM_BOUNDARY, NO_LEGACY)', HANG, () => {
  const refused = (source: string, filePath: string) =>
    refusedBy('The design system imports only', `${source}\nexport { x }\n`, filePath)
  const legacy = (source: string, filePath: string) =>
    refusedBy('never imports the old one', `${source}\nexport { x }\n`, filePath)
  const INSIDE = 'src/design-system/lib/lint-fixture.ts'
  const KIT = 'src/design-system/kit/lint-fixture.ts'
  const FEATURE = 'src/components/library/lint-fixture.ts'

  it('refuses an import of the app from inside the design system', async () => {
    expect(await refused("import { x } from '@/emu'", INSIDE)).toBe(1)
    expect(await refused("import { x } from '@/lib/settingsModel'", INSIDE)).toBe(1)
    expect(await refused("import { x } from '@/components/cover/GameCover.vue'", INSIDE)).toBe(1)
    expect(await refused("import { x } from '@/navigation'", INSIDE)).toBe(1)
  })

  it('refuses the old design system from the new one, its Kit included', async () => {
    expect(await legacy("import { x } from '@/design-system-legacy/lib/cn'", INSIDE)).toBe(1)
    expect(await legacy("import { x } from '@/design-system-legacy/components/button'", KIT)).toBe(
      1,
    )
  })

  it('allows its own modules, nav.ts and the generated contract', async () => {
    expect(await refused("import { x } from '@/design-system/lib/cn'", INSIDE)).toBe(0)
    expect(await refused("import { x } from '@/nav'", INSIDE)).toBe(0)
    expect(await refused("import { x } from '@/generated/app/Theme'", INSIDE)).toBe(0)
    expect(await refused("import { x } from './accent'", INSIDE)).toBe(0)
  })

  it('lets the Kit and the features import the app', async () => {
    expect(await refused("import { x } from '@/components/cover/GameCover.vue'", KIT)).toBe(0)
    expect(await refused("import { x } from '@/emu'", FEATURE)).toBe(0)
    expect(
      await legacy("import { x } from '@/design-system-legacy/components/button'", FEATURE),
    ).toBe(0)
  })
})

describe('old design system boundary (LEGACY_BOUNDARY)', HANG, () => {
  const refused = (source: string, filePath: string) =>
    refusedBy('The old design system imports only', `${source}\nexport { x }\n`, filePath)
  const INSIDE = 'src/design-system-legacy/lib/lint-fixture.ts'
  const KIT = 'src/design-system-legacy/kit/lint-fixture.ts'

  it('refuses an import of the app from inside it', async () => {
    expect(await refused("import { x } from '@/emu'", INSIDE)).toBe(1)
    expect(await refused("import { x } from '@/components/cover/GameCover.vue'", INSIDE)).toBe(1)
  })

  it('allows its own modules, the new design system, nav.ts and the generated contract', async () => {
    expect(await refused("import { x } from '@/design-system-legacy/lib/cn'", INSIDE)).toBe(0)
    expect(await refused("import { x } from '@/design-system/lib/themeKeys'", INSIDE)).toBe(0)
    expect(await refused("import { x } from '@/nav'", INSIDE)).toBe(0)
    expect(await refused("import { x } from '@/generated/app/Theme'", INSIDE)).toBe(0)
  })

  it('lets its Kit import the app', async () => {
    expect(await refused("import { x } from '@/components/cover/GameCover.vue'", KIT)).toBe(0)
  })
})

describe('no watch on a getter that returns an array (WATCH_ARRAY_GETTER)', HANG, () => {
  const MARKER = 'builds a new array at every run'
  const HEADER = "import { computed, ref, watch } from 'vue'\nconst a = ref(1)\nconst b = ref(2)\n"
  const refused = (code: string) =>
    refusedBy(MARKER, `${HEADER}${code}\n`, 'src/components/library/lint-fixture.ts')

  it('refuses an array literal given back by the getter, bare or typed', async () => {
    expect(await refused('watch(() => [a.value, b.value], () => {})')).toBe(1)
    expect(
      await refused('watch(() => [a.value, b.value] as const, () => {}, { deep: true })'),
    ).toBe(1)
    expect(await refused('watch(() => [a.value] satisfies number[], () => {})')).toBe(1)
    expect(
      await refused('watch(() => [a.value] as const satisfies readonly number[], () => {})'),
    ).toBe(1)
    expect(await refused('watch(() => <const>[a.value], () => {})')).toBe(1)
  })

  it('refuses one returned from a block body or a function expression', async () => {
    expect(await refused('watch(() => {\n  return [a.value, b.value]\n}, () => {})')).toBe(1)
    expect(await refused('watch(function () {\n  return [a.value] as const\n}, () => {})')).toBe(1)
  })

  it('refuses it in a single-file component too', async () => {
    const sfc = `<script setup lang="ts">\n${HEADER}watch(() => [a.value, b.value], () => {})\n</script>\n`
    expect(await refusedBy(MARKER, sfc, 'src/components/library/LintFixture.vue')).toBe(1)
  })

  it('allows an array of sources, a key, a plain source and arrays elsewhere', async () => {
    expect(await refused('watch([() => a.value, () => b.value], () => {})')).toBe(0)
    expect(await refused('watch([a, b], () => {})')).toBe(0)
    expect(await refused('watch(() => `${a.value}:${b.value}`, () => {})')).toBe(0)
    expect(await refused('watch(a, () => {})')).toBe(0)
    expect(await refused('watch(() => [a.value].length, () => {})')).toBe(0)
    expect(await refused('watch(() => a.value, () => [a.value])')).toBe(0)
    expect(await refused('export const pair = computed(() => [a.value, b.value])')).toBe(0)
  })
})

describe('typed message keys (TYPED_I18N)', HANG, () => {
  const refused = (source: string, filePath: string) =>
    refusedBy('accepts only the keys of en.json', `${source}\nexport { useI18n }\n`, filePath)
  const FEATURE = 'src/components/library/lint-fixture.ts'

  it("refuses vue-i18n's own useI18n, wherever the file is", async () => {
    expect(await refused("import { useI18n } from 'vue-i18n'", FEATURE)).toBe(1)
    expect(await refused("import { useI18n } from 'vue-i18n'", 'src/lib/lint-fixture.ts')).toBe(1)
    expect(
      await refused(
        "import { useI18n } from 'vue-i18n'",
        'src/design-system-legacy/lib/lint-fixture.ts',
      ),
    ).toBe(1)
  })

  it('allows the typed one, and vue-i18n for what is not useI18n', async () => {
    expect(await refused("import { useI18n } from '@/i18n/typed'", FEATURE)).toBe(0)
    expect(
      await refusedBy(
        'accepts only the keys of en.json',
        "import { createI18n } from 'vue-i18n'\nexport { createI18n }\n",
        FEATURE,
      ),
    ).toBe(0)
    expect(await refused("import { useI18n } from 'vue-i18n'", 'src/i18n/typed.ts')).toBe(0)
  })
})
