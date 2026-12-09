// Bytes a core EmuDome ships must never carry (licence rule 4: no Nintendo keys or certificates),
// recognised by fingerprints: the key material itself is never in this repository.
//
// Each fingerprint stands for one 64-byte window of the forbidden bytes: a 32-bit rolling hash
// (Rabin-Karp, base 257, modulo 2^32) of the window, to find candidates in one pass over a binary,
// and the window's sha256, to confirm one. Neither gives back any byte of the window. A binary that
// holds a window, anywhere, is refused. Each forbidden array has windows at its start, middle and
// end, so a part of it is caught too.
//
//   import { forbiddenIn } from './core-forbidden.mjs'   forbiddenIn(coreId, bytes) -> [{ what, offset }]
//   import { forbiddenInSource } from './core-forbidden.mjs'   a file of a source tree: its bytes, and for a C / C++
//                                    file the bytes of its `0x..` arrays (a key blob written as source)
//   node scripts/core-forbidden.mjs scan <core id> <file>...   exit 1 when a file holds one (a C / C++ file also as `0x..` arrays)
//   node scripts/core-forbidden.mjs fingerprint <file> <offset>...   the fingerprints of windows of a
//                                    file (to add an entry: run it on the upstream header's bytes,
//                                    written out to a scratch file outside the repository)
//   node scripts/core-forbidden.mjs --self-test
//
// Used by scripts/core-build.mjs (a built core holding one is not installed) and by
// `scripts/cores.mjs check` (an installed core file holding one fails the check).
// Blind spots: the bytes stored transformed (compressed, re-encrypted, split across
// non-contiguous storage) are not seen; only the arrays listed here are looked for.

import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const WINDOW = 64
const BASE = 257

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')

/** BASE^(WINDOW-1) modulo 2^32: the weight of the byte leaving the window. */
const LEAVING = Array.from({ length: WINDOW - 1 }).reduce(acc => Math.imul(acc, BASE) >>> 0, 1)

const rollingOf = (bytes, start) => {
  let h = 0
  for (let i = start; i < start + WINDOW; i++) h = (Math.imul(h, BASE) + bytes[i]) >>> 0
  return h
}

/** The fingerprint of the window of `bytes` at `offset`. */
export const fingerprint = (bytes, offset) => ({
  rolling: rollingOf(bytes, offset).toString(16).padStart(8, '0'),
  sha256: sha256(bytes.subarray(offset, offset + WINDOW)),
})

/**
 * Per core id, what it must not carry. Azahar 2126.2's fingerprints were taken from the pinned
 * unified source tarball (cores.lock), never from a key file.
 */
export const FORBIDDEN = {
  azahar: [
    {
      what: "Azahar's built-in 3DS AES keys blob (src/core/hw/default_keys.h, ENABLE_BUILTIN_KEYBLOB)",
      windows: [
        { rolling: '31a960dc', sha256: '9c610ac3f17c0eaba6140f301172dc80f49e7032c44f2d96448cd67c851a15c8' },
        { rolling: '3791933e', sha256: 'e7ec6bba400931c2035bb1ffd76b5a06e6bc3c6223656b62164d7531842c65fc' },
        { rolling: 'd654e966', sha256: '06daf16fb1540de09202ed549d4fa00b8ff747f4dde7e7edbd4858d1148dacc4' },
      ],
    },
    {
      what: "Nintendo's ClCertA certificate (src/core/hle/service/http/ctr-common-1-cert.h)",
      windows: [
        { rolling: 'c20927c0', sha256: '208e47112ff6b488bb96e75963e08bf27dd5e0fd472ddd6623a119ab7c90c228' },
        { rolling: 'be3d84fd', sha256: 'e9b6298dcbff82272d33bd56f047ce6f0f5ef84930284da5f9ec236bf18fc504' },
        { rolling: 'a250d882', sha256: 'ebfeaa8d9c0ac3dd7c0cd3d89039d50634e4ee69a35e1bbc844e6aa64ad3979a' },
      ],
    },
    {
      what: "Nintendo's ClCertA private key (src/core/hle/service/http/ctr-common-1-key.h)",
      windows: [
        { rolling: 'fb9a9a35', sha256: '5bd7e869ae826c1aa9ef528504f9db59021556923c0e535de95c240f4b904336' },
        { rolling: 'ccd2bcf7', sha256: '00f38f2abc48967020d804c4f6d26d6052be1b68e5cafb67172a972437e63e4d' },
        { rolling: '6d0dfea3', sha256: '5f7bdfa65ce51af96720ea70157d4eb4f8fe3dc4025224adec7f85e048b8a11d' },
      ],
    },
  ],
}

/** Every listed array found in `bytes`, with the offset of the first window that matched. */
export const scan = (bytes, entries) => {
  const wanted = new Map()
  for (const entry of entries) {
    for (const w of entry.windows) {
      const key = parseInt(w.rolling, 16)
      wanted.set(key, [...(wanted.get(key) ?? []), { entry, sha256: w.sha256 }])
    }
  }
  const found = new Map()
  if (bytes.length < WINDOW) return []
  let h = rollingOf(bytes, 0)
  for (let i = 0; ; i++) {
    const candidates = wanted.get(h)
    if (candidates) {
      const digest = sha256(bytes.subarray(i, i + WINDOW))
      for (const c of candidates) {
        if (c.sha256 === digest && !found.has(c.entry)) found.set(c.entry, i)
      }
    }
    if (i + WINDOW >= bytes.length) break
    h = (Math.imul((h - Math.imul(bytes[i], LEAVING)) >>> 0, BASE) + bytes[i + WINDOW]) >>> 0
  }
  return [...found].map(([entry, offset]) => ({ what: entry.what, offset }))
}

/** What core `id` must not carry, found in `bytes` (empty: clean, or nothing listed for it). */
export const forbiddenIn = (id, bytes) => scan(bytes, FORBIDDEN[id] ?? [])

/**
 * The bytes a C source file writes as `0x..` array elements, in order (every array of the file one
 * after the other): what the compiler puts into the binary, so what the fingerprints, taken from a
 * binary, can be compared with. Source of a key blob or a certificate (Azahar's `default_keys.h`,
 * `ctr-common-1-*.h`) is found this way, which the raw scan of the text would never see.
 */
export const hexArrayBytes = text => Buffer.from([...text.matchAll(/\b0[xX]([0-9a-fA-F]{2})\b/g)].map(m => parseInt(m[1], 16)))

const SOURCE_FILE = /\.(h|hh|hpp|hxx|c|cc|cpp|cxx|inc|inl|S|s|asm|txt|cmake)$/

/**
 * What core `id` must not carry, found in a file of the source tree: the bytes of the file itself, and, for
 * a C / C++ / assembly file, the bytes of its `0x..` arrays. `name` is the file's path.
 */
export const forbiddenInSource = (id, name, bytes) => {
  const entries = FORBIDDEN[id] ?? []
  const raw = scan(bytes, entries)
  if (!SOURCE_FILE.test(name) || bytes.length < WINDOW * 5) return raw
  const decoded = scan(hexArrayBytes(bytes.toString('latin1')), entries)
  return [...raw, ...decoded.filter(d => !raw.some(r => r.what === d.what))]
}

/** Each listed fingerprint is well formed, and the scan finds a window and only it. */
const selfTest = () => {
  const problems = []
  for (const [id, entries] of Object.entries(FORBIDDEN)) {
    for (const e of entries) {
      if (e.windows.length === 0) problems.push(`${id}: ${e.what} has no window`)
      for (const w of e.windows) {
        if (!/^[0-9a-f]{8}$/.test(w.rolling) || !/^[0-9a-f]{64}$/.test(w.sha256)) {
          problems.push(`${id}: ${e.what}: malformed fingerprint`)
        }
      }
    }
  }
  // A made-up secret (pseudo-random, fixed seed) hidden in made-up data: found at its offset, and
  // nothing found once one of its bytes changes.
  let seed = 0x2545f491
  const random = length =>
    Buffer.from(
      Array.from({ length }, () => {
        seed = (Math.imul(seed, 1103515245) + 12345) >>> 0
        return seed >>> 24
      }),
    )
  const secret = random(300)
  const entry = { what: 'made-up secret', windows: [fingerprint(secret, 0), fingerprint(secret, 236)] }
  const haystack = Buffer.concat([random(100003), secret, random(777)])
  const hit = scan(haystack, [entry])
  if (hit.length !== 1 || hit[0].offset !== 100003) problems.push(`self-test: scan found ${JSON.stringify(hit)}`)
  const tail = Buffer.concat([random(5000), secret.subarray(200)])
  if (scan(tail, [entry]).length !== 1) problems.push('self-test: a part of the secret was not found')
  haystack[100003 + 10] ^= 1
  haystack[100003 + 250] ^= 1
  if (scan(haystack, [entry]).length !== 0) problems.push('self-test: a changed secret was still found')
  // The same secret written as a C array in a header (with other numbers around it) is found in the source.
  const asArray = `// header\nconst int n = 0x10;\nconst unsigned char k[] = {\n${[...secret].map(b => `0x${b.toString(16).padStart(2, '0')}`).join(', ')}\n};\n`
  const sourceHit = scan(hexArrayBytes(asArray), [entry])
  if (sourceHit.length !== 1) problems.push('self-test: the secret written as a C array was not found')
  if (scan(Buffer.from(asArray), [entry]).length !== 0) problems.push('self-test: the text of the array matched as bytes')
  if (problems.length > 0) {
    console.error(problems.join('\n'))
    process.exitCode = 1
  } else {
    console.log('core-forbidden self-test: fingerprints well formed, the scan finds a window and only it')
  }
}

const main = () => {
  const [command, ...args] = process.argv.slice(2)
  if (command === '--self-test') return selfTest()
  if (command === 'fingerprint') {
    const bytes = fs.readFileSync(args[0])
    for (const offset of args.slice(1).map(Number)) console.log(JSON.stringify(fingerprint(bytes, offset)))
    return undefined
  }
  if (command === 'scan') {
    const [id, ...files] = args
    if (!FORBIDDEN[id]) throw new Error(`no fingerprints for core ${id}`)
    for (const file of files) {
      const found = forbiddenInSource(id, file, fs.readFileSync(file))
      if (found.length > 0) process.exitCode = 1
      console.log(
        found.length === 0
          ? `${file}: clean`
          : `${file}: ${found.map(f => `${f.what} at offset ${f.offset}`).join('; ')}`,
      )
    }
    return undefined
  }
  console.error('usage: node scripts/core-forbidden.mjs scan <core> <file>... | fingerprint <file> <offset>... | --self-test')
  process.exitCode = 1
  return undefined
}

if (process.argv[1] && path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1])) main()
