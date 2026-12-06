// The source EmuDome builds Azahar from, and offers under the GPL: Azahar's unified source tarball
// (cores.lock azahar `source.clean.from`) with EmuDome's patches applied and the files licence rule 4
// and rule 2 keep out of the build removed, written as a new tarball that anyone can make again from
// the official one with this file (Trello #268).
//
//   node scripts/azahar-source.mjs make [--official <file>] [--work-dir D] [--out D] [--pin]
//       Makes <out>/<top>.tar.xz from the official tarball (downloaded and sha256-checked, or --official)
//       and prints the sha256 of the tar and of the compressed file. Without --pin both must be the
//       ones cores.lock pins (`source.clean.tar_sha256`, `source.archive_sha256`); the compressed one
//       depends on the xz program (its version is in `source.clean.compression`), the tar does not:
//       a reviewer with another xz compares the tar. --pin only prints them (a new pin).
//   node scripts/azahar-source.mjs verify <file>
//       Checks a cleaned tarball (the one published, or one made here): its sha256, the sha256 of its
//       tar, that none of `source.clean.remove` is in it, and that none of its files holds a byte
//       scripts/core-forbidden.mjs lists.
//   node scripts/azahar-source.mjs --self-test
//
// What the cleaning does, in this order, every step checked:
//   1. the official tarball is read here (no tool from it runs); `remove` lists the paths dropped (a file,
//      or a folder with everything under it); a path that matches nothing fails, so a changed tarball
//      cannot silently keep a file;
//   2. what is left is written into a work folder, EmuDome's patches (`source.clean.patches`, sha256-
//      checked, `git apply`) are applied to it, and each file is read back;
//   3. the tar: a fixed top folder (`top`), entries sorted by path, every time `build.source_date_epoch`,
//      owner root:root (uid 0, gid 0), mode 0644 / 0755, no extended header but a path longer than
//      ustar holds (a `path` / `linkpath` record only, no times), symbolic links kept as links;
//   4. every file of the new tar is scanned for the bytes core-forbidden.mjs lists: one hit refuses it;
//   5. compressed with `xz -6 -T1 --check=crc64` (one thread: the output does not depend on the cores).
// The removals are already known to the build: the key blob is compiled only with ENABLE_BUILTIN_KEYBLOB
// (off), ClCertA by an include that patch 0001 drops, LibreSSL by a CMake block that patch 0002 drops.
//
// Blind spots: the scan finds the arrays core-forbidden.mjs lists, not other Nintendo material; the
// compressed file depends on xz.

import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { BuildFailure, applyPatches, downloadArchive, findXz, tarOf } from './core-build.mjs'
import { FORBIDDEN, WINDOW, fingerprint, forbiddenInSource, hexArrayBytes, scan } from './core-forbidden.mjs'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const LOCK = path.join(ROOT, 'cores.lock')

export class CleanFailure extends Error {}
const fail = message => {
  throw new CleanFailure(message)
}

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')

/** `xz -6 -T1 --check=crc64`: the options the compressed tarball is made with. */
export const XZ_ARGS = ['-6', '-T1', '--check=crc64']

// --- Reading a tar (ustar, pax and GNU long names), links included

const cString = (block, start, length) => {
  const raw = block.subarray(start, start + length)
  const end = raw.indexOf(0)
  return raw.toString('utf8', 0, end < 0 ? raw.length : end)
}

const paxRecords = body => {
  const records = {}
  let at = 0
  while (at < body.length) {
    const space = body.indexOf(0x20, at)
    const length = Number(body.toString('utf8', at, space))
    if (!Number.isInteger(length) || length <= 0) fail('broken pax header')
    const record = body.toString('utf8', space + 1, at + length - 1)
    const eq = record.indexOf('=')
    records[record.slice(0, eq)] = record.slice(eq + 1)
    at += length
  }
  return records
}

/**
 * The entries of a tar: `{ path, type ('0' file, '5' folder, '2' symbolic link, '1' hard link), mode,
 * linkname, body }`, the path as the archive spells it (top folder included, no trailing slash).
 */
export const readTar = tar => {
  const entries = []
  let offset = 0
  let pending = {}
  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512)
    if (header.every(b => b === 0)) break
    const size = parseInt(cString(header, 124, 12).trim() || '0', 8)
    const type = String.fromCharCode(header[156] || 0x30)
    const body = tar.subarray(offset + 512, offset + 512 + size)
    offset += 512 + Math.ceil(size / 512) * 512
    if (type === 'g') continue
    if (type === 'x') {
      pending = { ...pending, ...paxRecords(body) }
      continue
    }
    if (type === 'L') {
      pending = { ...pending, path: cString(body, 0, body.length) }
      continue
    }
    if (type === 'K') {
      pending = { ...pending, linkpath: cString(body, 0, body.length) }
      continue
    }
    const prefix = cString(header, 345, 155)
    const name = pending.path ?? (prefix ? `${prefix}/${cString(header, 0, 100)}` : cString(header, 0, 100))
    const linkname = pending.linkpath ?? cString(header, 157, 100)
    pending = {}
    if (!['0', '7', '5', '2', '1'].includes(type)) fail(`tar entry ${name}: unsupported kind '${type}'`)
    entries.push({
      path: name.replace(/\/+$/, ''),
      type: type === '7' ? '0' : type,
      mode: parseInt(cString(header, 100, 8).trim() || '644', 8),
      linkname,
      body: type === '0' || type === '7' ? body : Buffer.alloc(0),
    })
  }
  if (entries.length === 0) fail('the tarball holds no entry')
  return entries
}

// --- Writing a tar, the same bytes from the same entries

const octal = (n, length) => `${n.toString(8).padStart(length - 1, '0')}\0`

const header = ({ name, prefix = '', mode, size, mtime, type, linkname = '' }) => {
  const block = Buffer.alloc(512)
  const put = (text, at, length) => block.write(text, at, length, 'utf8')
  put(name, 0, 100)
  put(octal(mode, 8), 100, 8)
  put(octal(0, 8), 108, 8) // uid
  put(octal(0, 8), 116, 8) // gid
  put(octal(size, 12), 124, 12)
  put(octal(mtime, 12), 136, 12)
  block.fill(0x20, 148, 156) // the checksum, counted as spaces
  put(type, 156, 1)
  put(linkname, 157, 100)
  put('ustar\0', 257, 6)
  put('00', 263, 2)
  put('root', 265, 32)
  put('root', 297, 32)
  put(octal(0, 8), 329, 8)
  put(octal(0, 8), 337, 8)
  put(prefix, 345, 155)
  const sum = block.reduce((total, b) => total + b, 0)
  put(`${sum.toString(8).padStart(6, '0')}\0 `, 148, 8)
  return block
}

const padded = body => {
  const rest = body.length % 512
  return rest === 0 ? body : Buffer.concat([body, Buffer.alloc(512 - rest)])
}

/** A pax record `<length> <key>=<value>\n`, the length counting its own digits. */
const paxRecord = (key, value) => {
  const rest = Buffer.byteLength(` ${key}=${value}\n`)
  let length = rest + String(rest).length
  if (String(length).length !== String(rest).length) length = rest + String(length).length
  return `${length} ${key}=${value}\n`
}

/** The ustar `name` / `prefix` of a path, or null when it needs an extended header. */
const splitPath = name => {
  if (Buffer.byteLength(name) <= 100) return { name, prefix: '' }
  for (let i = name.lastIndexOf('/'); i > 0; i = name.lastIndexOf('/', i - 1)) {
    const prefix = name.slice(0, i)
    const rest = name.slice(i + 1)
    if (Buffer.byteLength(prefix) <= 155 && Buffer.byteLength(rest) <= 100 && rest !== '') return { name: rest, prefix }
  }
  return null
}

/**
 * A tar of `entries` (as `readTar` gives them), in the order given: every time `mtime`, owner root:root,
 * mode 0644 / 0755 (0777 for a link), a folder's path ending in `/`. Nothing in it depends on when or
 * where it was made.
 */
export const writeTar = (entries, mtime) => {
  const chunks = []
  for (const entry of entries) {
    const isDir = entry.type === '5'
    const isLink = entry.type === '2' || entry.type === '1'
    const name = isDir ? `${entry.path}/` : entry.path
    const linkname = isLink ? entry.linkname : ''
    const split = splitPath(name)
    const longLink = Buffer.byteLength(linkname) > 100
    if (split === null || longLink) {
      const records = [
        ...(split === null ? [paxRecord('path', name)] : []),
        ...(longLink ? [paxRecord('linkpath', linkname)] : []),
      ].join('')
      const body = Buffer.from(records)
      chunks.push(header({ name: '././@PaxHeader', mode: 0o644, size: body.length, mtime, type: 'x' }), padded(body))
    }
    const mode = isLink ? 0o777 : isDir || entry.mode & 0o111 ? 0o755 : 0o644
    const type = isDir ? '5' : isLink ? entry.type : '0'
    const body = type === '0' ? entry.body : Buffer.alloc(0)
    chunks.push(
      header({
        name: (split ?? { name: name.slice(0, 100) }).name,
        prefix: split?.prefix ?? '',
        mode,
        size: body.length,
        mtime,
        type,
        linkname: longLink ? '' : linkname,
      }),
      padded(body),
    )
  }
  chunks.push(Buffer.alloc(1024))
  return Buffer.concat(chunks)
}

// --- The cleaning

/** The top folder every entry sits in. */
const topOf = entries => {
  const tops = new Set(entries.map(e => e.path.split('/')[0]))
  return tops.size === 1 ? [...tops][0] : fail(`the tarball has ${tops.size} top folders, not one`)
}

/**
 * `entries` without `remove` (paths relative to the top folder: a file, or a folder and everything
 * under it). A path that matches nothing fails.
 */
export const withoutRemoved = (entries, remove) => {
  const top = topOf(entries)
  const gone = remove.map(r => `${top}/${r}`)
  const matches = (entry, g) => entry.path === g || entry.path.startsWith(`${g}/`)
  const missing = gone.filter(g => !entries.some(e => matches(e, g)))
  if (missing.length > 0) fail(`nothing to remove at ${missing.join(', ')}: is this the tarball cores.lock pins?`)
  return entries.filter(e => !gone.some(g => matches(e, g)))
}

/** The forbidden bytes (core-forbidden.mjs) found in the files of `entries`: `[{ path, what }]`. */
export const forbiddenInEntries = (entries, find) =>
  entries
    .filter(e => e.type === '0')
    .flatMap(e => find(e.path, e.body).map(hit => ({ path: e.path, what: hit.what })))

const writeTree = (entries, dir) => {
  const top = topOf(entries)
  for (const e of entries) {
    const target = path.join(dir, ...e.path.split('/').slice(1))
    if (e.path === top) continue
    if (e.path.split('/').some(part => part === '..' || part.includes(':') || part.includes('\\'))) {
      fail(`tar entry ${e.path} leaves the source folder`)
    }
    if (e.type === '5') fs.mkdirSync(target, { recursive: true })
    else if (e.type === '0') {
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.writeFileSync(target, e.body)
    }
  }
}

/**
 * The cleaned plain tar from the official plain tar (`officialTar`): `clean` is cores.lock's
 * `source.clean`, `epoch` the time every entry gets, `work` a folder for the tree the patches are applied to.
 * Throws a CleanFailure when a removal matches nothing, a patch does not apply or a forbidden array is left.
 */
export const cleanTar = ({ officialTar, clean, epoch, work, id = 'azahar' }) => {
  const official = readTar(officialTar)
  const top = topOf(official)
  const kept = withoutRemoved(official, clean.remove)
  console.log(`${top}: ${official.length} entries, ${official.length - kept.length} removed (${clean.remove.length} paths)`)
  const tree = path.join(work, 'tree')
  fs.rmSync(tree, { recursive: true, force: true })
  fs.mkdirSync(tree, { recursive: true })
  writeTree(kept, tree)
  applyPatches(clean.patches ?? [], tree)
  const byPath = new Map(kept.map(e => [e.path, e]))
  const entries = kept.map(e => {
    if (e.type !== '0') return e
    const file = path.join(tree, ...e.path.split('/').slice(1))
    return { ...e, body: fs.readFileSync(file) }
  })
  // A file a patch created (none today) is added with the default mode.
  const present = new Set(byPath.keys())
  for (const rel of fs.readdirSync(tree, { recursive: true, withFileTypes: true })) {
    const full = path.join(rel.parentPath ?? rel.path, rel.name)
    const name = `${top}/${path.relative(tree, full).split(path.sep).join('/')}`
    if (rel.isFile() && !present.has(name)) {
      entries.push({ path: name, type: '0', mode: 0o644, linkname: '', body: fs.readFileSync(full) })
    }
  }
  // The top folder named `clean.top` (a hard link's target follows), entries sorted by path.
  const rename = p => `${clean.top}${p.slice(top.length)}`
  const renamed = entries
    .map(e => ({ ...e, path: rename(e.path), linkname: e.type === '1' ? rename(e.linkname) : e.linkname }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  const find = (name, bytes) => forbiddenInSource(id, name, bytes)
  // Control: the scan must find the arrays in the files just removed (it reads the source's `0x..` arrays,
  // not only raw bytes), or a clean result below would mean nothing.
  const removed = official.filter(e => !byPath.has(e.path))
  const seen = forbiddenInEntries(removed, find)
  console.log(`scan control: the removed files hold ${seen.length} listed array(s): ${seen.map(h => path.posix.basename(h.path)).join(', ')}`)
  if (seen.length < (FORBIDDEN[id] ?? []).length) fail('the scan does not find every listed array in the removed files: it is blind')
  const hits = forbiddenInEntries(renamed, find)
  if (hits.length > 0) fail(`the cleaned source still holds ${hits.map(h => `${h.what} in ${h.path}`).join('; ')}`)
  console.log(`${clean.top}: ${renamed.length} entries; none of the bytes core-forbidden.mjs lists in any file`)
  fs.rmSync(tree, { recursive: true, force: true })
  return writeTar(renamed, epoch)
}

/** `tar` compressed with xz, the options of `XZ_ARGS`, into `<scratch>.tar` / `<scratch>.tar.xz`; the bytes. */
export const compressXz = (tar, scratch) => {
  const xz = findXz()
  fs.writeFileSync(`${scratch}.tar`, tar)
  const input = fs.openSync(`${scratch}.tar`, 'r')
  const outputFd = fs.openSync(`${scratch}.tar.xz`, 'w')
  try {
    const result = spawnSync(xz, [...XZ_ARGS, '-c'], { stdio: [input, outputFd, 'inherit'] })
    if (result.error || result.status !== 0) fail('xz could not compress the tarball')
  } finally {
    fs.closeSync(input)
    fs.closeSync(outputFd)
  }
  const bytes = fs.readFileSync(`${scratch}.tar.xz`)
  fs.rmSync(`${scratch}.tar`)
  return bytes
}

/**
 * The cleaned tarball of a core from its lock entry: the official archive (downloaded into
 * `<work>/upstream`, sha256-checked), cleaned. Returns `{ tar, tarSha256 }`; with `compress` also `xz`.
 */
export const cleanSource = async ({ id, core, work, compress = false, officialFile }) => {
  const { clean } = core.source
  const dir = path.join(work, 'clean')
  fs.mkdirSync(dir, { recursive: true })
  const official = officialFile
    ? fs.readFileSync(officialFile)
    : await downloadArchive(
        'upstream source archive',
        { commit: core.source.commit, archive: clean.from, archive_sha256: clean.from_sha256 },
        path.join(work, 'upstream'),
        `upstream-${core.source.commit}`,
      )
  if (sha256(official) !== clean.from_sha256) fail(`the official tarball's sha256 is not ${clean.from_sha256}`)
  const officialTar = tarOf(official, clean.from, path.join(dir, 'official'))
  const tar = cleanTar({ officialTar, clean, epoch: core.build.source_date_epoch, work: dir, id })
  return { tar, tarSha256: sha256(tar), ...(compress ? { xz: compressXz(tar, path.join(dir, clean.top)) } : {}) }
}

// --- Command line

const readLock = () => JSON.parse(fs.readFileSync(LOCK, 'utf8'))

const arg = (argv, name) => {
  const i = argv.indexOf(name)
  return i < 0 ? undefined : argv[i + 1]
}

const runMake = async argv => {
  const core = readLock().cores.azahar
  const { clean } = core.source
  const work = path.resolve(arg(argv, '--work-dir') ?? path.join(process.env.EMUDOME_CORE_BUILD_DIR ?? 'azahar-source', 'x'))
  const out = path.resolve(arg(argv, '--out') ?? work)
  const result = await cleanSource({ id: 'azahar', core, work, compress: true, officialFile: arg(argv, '--official') })
  fs.mkdirSync(out, { recursive: true })
  const file = path.join(out, `${clean.top}.tar.xz`)
  fs.writeFileSync(file, result.xz)
  const xzSha = sha256(result.xz)
  console.log(`${file}\n  tar sha256 ${result.tarSha256}\n  xz  sha256 ${xzSha}`)
  if (argv.includes('--pin')) return
  if (result.tarSha256 !== clean.tar_sha256) {
    fail(`the tar's sha256 is not the pinned ${clean.tar_sha256} (source.clean.tar_sha256): the cleaning gave other bytes`)
  }
  if (xzSha !== core.source.archive_sha256) {
    fail(
      `the tar is the pinned one, the compressed file is not (${core.source.archive_sha256}): another xz than` +
        ` ${clean.compression}? Compare the tar, or publish the file cores.lock pins.`,
    )
  }
  console.log('Done: the cleaned source is exactly what cores.lock pins.')
}

/** Reads a cleaned tarball and checks it against cores.lock; the problems as sentences. */
export const verifyCleaned = (file, core, id = 'azahar') => {
  const { clean } = core.source
  const bytes = fs.readFileSync(file)
  const problems = []
  if (sha256(bytes) !== core.source.archive_sha256) problems.push(`${file}: sha256 is not ${core.source.archive_sha256}`)
  const tar = tarOf(bytes, file.endsWith('.tar.xz') ? 'x.tar.xz' : 'x.tar.gz', `${file}-x`)
  if (sha256(tar) !== clean.tar_sha256) problems.push(`${file}: its tar's sha256 is not ${clean.tar_sha256}`)
  const entries = readTar(tar)
  const top = topOf(entries)
  if (top !== clean.top) problems.push(`its top folder is ${top}, not ${clean.top}`)
  for (const r of clean.remove) {
    if (entries.some(e => e.path === `${top}/${r}` || e.path.startsWith(`${top}/${r}/`))) problems.push(`it holds ${r}`)
  }
  for (const hit of forbiddenInEntries(entries, (name, bytes) => forbiddenInSource(id, name, bytes))) problems.push(`${hit.path} holds ${hit.what}`)
  return problems
}

const runVerify = argv => {
  const file = argv.find(a => !a.startsWith('--')) ?? fail('usage: node scripts/azahar-source.mjs verify <file>')
  const problems = verifyCleaned(path.resolve(file), readLock().cores.azahar)
  if (problems.length > 0) fail(`VERIFY FAILED:\n  ${problems.join('\n  ')}`)
  console.log(`${file}: the pinned cleaned source, none of the removed files, none of the forbidden bytes.`)
}

// --- Self-test

const selfTest = () => {
  const problems = []
  const need = (ok, what) => {
    if (!ok) problems.push(what)
  }
  const file = (p, text, mode = 0o644) => ({ path: p, type: '0', mode, linkname: '', body: Buffer.from(text) })
  const dir = p => ({ path: p, type: '5', mode: 0o755, linkname: '', body: Buffer.alloc(0) })
  const longName = `t/${'d'.repeat(120)}/${'e'.repeat(60)}/file.txt`
  const veryLong = `t/${'f'.repeat(200)}`
  const entries = [
    dir('t'),
    file('t/a.txt', 'a'),
    file('t/run.sh', '#!/bin/sh\n', 0o755),
    file('t/keys/k.h', 'secret'),
    file(longName, 'long'),
    file(veryLong, 'verylong'),
    { path: 't/link', type: '2', mode: 0o777, linkname: `../${'g'.repeat(130)}`, body: Buffer.alloc(0) },
  ]
  // Write, read: the same entries; written twice from another order and other times: the same bytes.
  const tar = writeTar(entries, 1000)
  const back = readTar(tar)
  need(back.length === entries.length, 'a tar written and read back has other entries')
  need(
    back.every((e, i) => e.path === entries[i].path && e.type === entries[i].type && e.body.equals(entries[i].body)),
    'a tar written and read back differs',
  )
  need(back[2].mode === 0o755 && back[1].mode === 0o644, 'modes are not 0644 / 0755')
  need(back[6].linkname === entries[6].linkname, 'a long link name did not survive')
  need(writeTar(entries.map(e => ({ ...e, mode: e.mode | 0o022 })), 1000).equals(tar), 'the group / other bits changed the bytes')
  need(!writeTar(entries, 1001).equals(tar), 'the time is not written')
  // Removal: a folder, a file, and a path that matches nothing.
  const gone = withoutRemoved(entries, ['keys'])
  need(gone.length === entries.length - 1 && !gone.some(e => e.path.startsWith('t/keys')), 'a removed folder stayed')
  let refused = false
  try {
    withoutRemoved(entries, ['nothing/here'])
  } catch (error) {
    refused = error instanceof CleanFailure
  }
  need(refused, 'a removal that matches nothing was accepted')
  // The scan: made-up bytes (never a real key) listed as forbidden are found in a file's body.
  const secret = Buffer.from(Array.from({ length: WINDOW * 2 }, (_, i) => (i * 97 + 13) % 251))
  const listed = [{ what: 'a stand-in array', windows: [fingerprint(secret, 0), fingerprint(secret, WINDOW)] }]
  const dirty = [...entries, { ...file('t/b.bin', ''), body: Buffer.concat([Buffer.alloc(300), secret]) }]
  const hits = forbiddenInEntries(readTar(writeTar(dirty, 1)), (_, bytes) => scan(bytes, listed))
  need(hits.length === 1 && hits[0].path === 't/b.bin', 'the scan did not find the stand-in array in a tar')
  need(forbiddenInEntries(entries, (_, bytes) => scan(bytes, listed)).length === 0, 'the scan found something in clean files')
  // The same bytes as the `0x..` array of a header: found through hexArrayBytes, not by the raw scan.
  const header = Buffer.from(`const unsigned char k[] = {\n${[...secret].map(b => `0x${b.toString(16).padStart(2, '0')}`).join(', ')}\n};\n`)
  need(scan(header, listed).length === 0, 'the raw scan matched the text of an array')
  need(scan(hexArrayBytes(header.toString('latin1')), listed).length === 1, 'the array of a header was not decoded')
  if (problems.length > 0) {
    console.error(problems.join('\n'))
    process.exitCode = 1
  } else {
    console.log('azahar-source self-test: tar write / read, removal, scan of every file')
  }
}

const main = async () => {
  const [command, ...rest] = process.argv.slice(2)
  if (command === '--self-test') return selfTest()
  if (command === 'make') return runMake(rest)
  if (command === 'verify') return runVerify(rest)
  return fail('usage: node scripts/azahar-source.mjs make [--official F] [--work-dir D] [--out D] [--pin] | verify <file> | --self-test')
}

if (process.argv[1] && path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1])) {
  main().catch(error => {
    if (!(error instanceof CleanFailure || error instanceof BuildFailure)) throw error
    console.error(error.message)
    process.exitCode = 1
  })
}
