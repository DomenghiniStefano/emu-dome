// ESLint for the frontend (app/src and the config files of app/). Formatting belongs to Prettier:
// eslint-config-prettier comes last and switches off every rule that would fight it.
import js from '@eslint/js'
import pluginVue from 'eslint-plugin-vue'
import { withVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'
import prettier from 'eslint-config-prettier/flat'
import globals from 'globals'

const OTHER_FOLDER = 'Import from another folder through `@/`; `./name` is for the same folder.'
// vue-i18n's own `t` takes any string, so a wrong key compiles; the `useI18n` of `@/i18n/typed`
// checks the key against en.json (CLAUDE.md «What is checked»).
const TYPED_I18N = 'Import `useI18n` from `@/i18n/typed`: its `t` accepts only the keys of en.json.'
const UNTYPED_USE_I18N = [{ name: 'vue-i18n', importNames: ['useI18n'], message: TYPED_I18N }]
const DESIGN_SYSTEM_BOUNDARY =
  'The design system imports only @/design-system/…, @/nav and @/generated/… (src/design-system/README.md).'
const LEGACY_BOUNDARY =
  'The old design system imports only its own modules, @/design-system/…, @/nav and @/generated/… (src/design-system-legacy/README.md).'
const NO_LEGACY =
  'The new design system never imports the old one (src/design-system/README.md «The boundary»).'
// A relative path that leaves the file's folder (`../x`, `./sub/x`), as an esquery attribute
// (`\x2F` is `/`: esquery ends a regex at a bare slash).
const RELATIVE_ELSEWHERE = '[value=/^\\.\\.\\x2F|^\\.\\x2F[^?]*\\x2F/]'

// Errors never vanish (CLAUDE.md, engineering rule 6): a bridge call whose promise is dropped,
// `void emu.x()` or a bare `emu.x()` statement, loses its failure. Hand it to `report` / `ignore`
// (src/lib/errors.ts), or await it where the error is handled. Seen failing on its fixture in
// src/lib/lintRules.lint.test.ts. Blind spots: a call through an alias (`const c = emu.controls`),
// through a wrapper (`void load()` where `load` lets the bridge's error out), and `.then()`
// without a `.catch`; the global handlers (lib/errors.ts `catchEverything`) still report those.
const DROPPED_EMU_CALL = 'Hand the promise to report() / ignore() (src/lib/errors.ts) or await it.'
const EMU_CALL =
  "CallExpression:matches([callee.object.name='emu'], [callee.object.object.name='emu'])"

// No `watch(() => [a, b], cb)` (Trello #184): the getter builds a new array at every run, so Vue
// sees a new value each time anything it reads is replaced, equal values included, and runs the
// callback again (a Drive list once reloaded in a loop, 189 calls in 90 s). Watch an array of
// sources, `watch([() => a, () => b], cb)`, which Vue compares one by one, or a getter returning a
// primitive key. Refused: watch's first argument a getter (arrow or `function`) whose expression
// body, or a `return` directly in its block body, is an array literal, bare or inside up to two of
// `as const` / `satisfies` / `<T>`. Seen failing on its fixture in src/lib/lintRules.lint.test.ts.
// Blind spots: `watch` imported under another name, an array built elsewhere (`return pair`,
// `[a].concat(b)`, a helper), a `return` nested in an `if` or a loop, and an object literal
// (`() => ({ a, b })`), which has the same problem and is left to review.
const WATCH_ARRAY_GETTER =
  'This getter builds a new array at every run, so Vue sees a change each time and runs the callback again: watch an array of sources, `watch([() => a, () => b], cb)`, or return a primitive key.'
const WATCH_GETTER =
  "CallExpression[callee.name='watch'] > :matches(ArrowFunctionExpression, FunctionExpression):first-child"
const TS_WRAPPER = ':matches(TSAsExpression, TSSatisfiesExpression, TSTypeAssertion)'
// Where the getter gives its value back: its expression body, or a `return` in its block body.
const GIVEN_BACK = [
  { parent: WATCH_GETTER, field: 'body' },
  { parent: `${WATCH_GETTER} > BlockStatement > ReturnStatement`, field: 'argument' },
]
const WATCH_ARRAY_GETTER_SELECTORS = GIVEN_BACK.flatMap(({ parent, field }) => [
  `${parent} > ArrayExpression.${field}`,
  `${parent} > ${TS_WRAPPER}.${field} > ArrayExpression.expression`,
  `${parent} > ${TS_WRAPPER}.${field} > ${TS_WRAPPER}.expression > ArrayExpression.expression`,
])

export default withVueTs(
  {
    // src/generated: written by ts-rs from the Rust types (crates/emudome-core/src/contract.rs)
    // and compared byte for byte by a cargo test; its files import each other across its own
    // subfolders (`../X`), which the import rule below refuses in hand-written code.
    ignores: ['dist', 'node_modules', 'src-tauri', 'src/generated'],
  },
  js.configs.recommended,
  pluginVue.configs['flat/essential'],
  vueTsConfigs.recommended,
  {
    // `const { a: _a, ...rest } = obj` is how a field is left out of a copy.
    rules: { '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true }] },
  },
  {
    // The Vite and ESLint configs run in Node, outside the webview.
    files: ['vite.config.ts', 'eslint.config.js'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['src/**'],
    languageOptions: { globals: globals.browser },
  },
  {
    // One import style (CLAUDE.md «Interface structure»): `./name` for a file in the same folder,
    // `@/path` for anything else, so a path reads the same in every file and survives a move.
    // Covers `import` / `export … from`, `import()` and `vi.mock`. Blind spot: a path that is not
    // a plain string literal (built at runtime, a template string). The same rule list refuses a
    // dropped bridge call (DROPPED_EMU_CALL above) and a watch on a getter that returns an array
    // (WATCH_ARRAY_GETTER above).
    files: ['src/**/*.{ts,vue}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: UNTYPED_USE_I18N,
          patterns: [{ regex: '^\\.\\./|^\\./[^?]*/', message: OTHER_FOLDER }],
        },
      ],
      'no-restricted-syntax': [
        'error',
        { selector: `ImportExpression > Literal${RELATIVE_ELSEWHERE}`, message: OTHER_FOLDER },
        {
          selector: `CallExpression[callee.object.name='vi'][callee.property.name='mock'] > Literal${RELATIVE_ELSEWHERE}`,
          message: OTHER_FOLDER,
        },
        {
          selector: `:matches(UnaryExpression[operator='void'], ExpressionStatement) > ${EMU_CALL}`,
          message: DROPPED_EMU_CALL,
        },
        ...WATCH_ARRAY_GETTER_SELECTORS.map(selector => ({
          selector,
          message: WATCH_ARRAY_GETTER,
        })),
      ],
    },
  },
  {
    // The design systems' boundaries (their README.md): a design system imports nothing of the app but
    // nav.ts (the primitives' controller keys) and src/generated (the Rust contract's types and the
    // settings catalogue), so it can be read, and one day moved, on its own; the new one
    // (src/design-system) never the old one (src/design-system-legacy), which may read the new one's
    // helpers. The Kit pages are the declared exception: they show the feature components too, the new
    // one never the old design system. Each block repeats the import-style pattern above (a later
    // block replaces a rule's options). Seen failing on their fixtures in src/lib/lintRules.lint.test.ts.
    // Blind spot: `import()` and `vi.mock` paths.
    files: ['src/design-system/**/*.{ts,vue}'],
    ignores: ['src/design-system/kit/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: UNTYPED_USE_I18N,
          patterns: [
            { regex: '^\\.\\./|^\\./[^?]*/', message: OTHER_FOLDER },
            { regex: '^@/design-system-legacy(/|$)', message: NO_LEGACY },
            { regex: '^@/(?!design-system/|nav$|generated/)', message: DESIGN_SYSTEM_BOUNDARY },
          ],
        },
      ],
    },
  },
  {
    files: ['src/design-system/kit/**/*.{ts,vue}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: UNTYPED_USE_I18N,
          patterns: [
            { regex: '^\\.\\./|^\\./[^?]*/', message: OTHER_FOLDER },
            { regex: '^@/design-system-legacy(/|$)', message: NO_LEGACY },
          ],
        },
      ],
    },
  },
  {
    files: ['src/design-system-legacy/**/*.{ts,vue}'],
    ignores: ['src/design-system-legacy/kit/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: UNTYPED_USE_I18N,
          patterns: [
            { regex: '^\\.\\./|^\\./[^?]*/', message: OTHER_FOLDER },
            {
              regex: '^@/(?!design-system-legacy/|design-system/|nav$|generated/)',
              message: LEGACY_BOUNDARY,
            },
          ],
        },
      ],
    },
  },
  {
    // The one place that wraps vue-i18n's `useI18n` in the typed one.
    files: ['src/i18n/typed.ts'],
    rules: { 'no-restricted-imports': 'off' },
  },
  {
    // The design system's primitives are one word each (Button.vue, Card.vue), as shadcn-vue names
    // them. The rule exists to avoid clashing with HTML elements; a folder of primitives imported
    // by name (`import { Button } from '@/design-system-legacy/components/button'`) is where single words belong.
    files: [
      'src/design-system/components/**/*.vue',
      'src/design-system-legacy/components/**/*.vue',
    ],
    rules: { 'vue/multi-word-component-names': 'off' },
  },
  prettier,
)
