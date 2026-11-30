#!/usr/bin/env node
/**
 * Standalone cross-verification: create an encrypted archive with 7z-wasm, then
 * list/extract it with the official native 7-Zip CLI.
 *
 * The native CLI is taken from WEB7Z_7ZA, .tools/7za.exe or PATH. Run
 * `pnpm fetch:test-cli` to place the official 26.06 x64 7za.exe in .tools/.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(import.meta.url)
const SevenZip = require('7z-wasm')
const pkgDir = path.dirname(require.resolve('7z-wasm/package.json'))
const password = 'CrossVerify-2026-中文'

function sha256(data) {
  return crypto.createHash('sha256').update(data).digest('hex')
}

function findNative() {
  const candidates = [process.env.WEB7Z_7ZA]
  if (process.platform === 'win32') candidates.push(path.join(root, '.tools/7za.exe'))
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) return candidate
  }
  for (const probeName of ['7za', '7zz']) {
    const probe = spawnSync(probeName, ['i'], { encoding: 'utf8', windowsHide: true })
    if (probe.status === 0) return probeName
  }
  return null
}

async function main() {
  const sevenZa = findNative()
  if (!sevenZa) {
    throw new Error(
      'Official 7-Zip CLI not found. Run `pnpm fetch:test-cli` or set WEB7Z_7ZA to 7za/7zz.',
    )
  }

  const files = [
    ['hello.txt', Buffer.from('hello\n')],
    ['中文 名称.txt', Buffer.from('中文\n')],
    ['sub/empty.bin', Buffer.alloc(0)],
    ['sub/nested/deep.bin', Buffer.from([1, 2, 3, 4, 5])],
  ]
  const logs = []
  const module = await SevenZip({
    locateFile: (file) => path.join(pkgDir, file),
    print: (line) => logs.push(line),
    printErr: (line) => logs.push(line),
  })
  module.FS.mkdir('/work')
  module.FS.mkdir('/work/src')
  for (const [relative, data] of files) {
    const parts = `/work/src/${relative}`.split('/')
    let current = ''
    for (const part of parts.slice(1, -1)) {
      current += `/${part}`
      try {
        module.FS.mkdir(current)
      } catch (error) {
        if (error?.errno !== 20) throw error
      }
    }
    module.FS.writeFile(`/work/src/${relative}`, data)
  }
  module.FS.chdir('/work/src')
  const status = module.callMain([
    'a',
    '-t7z',
    '-m0=lzma2',
    '-mx=5',
    '-mhe=on',
    `-p${password}`,
    '/work/out.7z',
    '.',
  ])
  if (status !== 0) throw new Error(`7z-wasm exited with ${status}\n${logs.join('')}`)
  const archive = Buffer.from(module.FS.readFile('/work/out.7z'))

  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'web7z-cross-'))
  try {
    const archivePath = path.join(work, 'out.7z')
    fs.writeFileSync(archivePath, archive)
    const list = spawnSync(sevenZa, ['l', '-slt', `-p${password}`, archivePath], {
      encoding: 'utf8',
      windowsHide: true,
    })
    if (list.status !== 0) throw new Error(`7za list failed: ${list.stderr || list.stdout}`)
    if (!/Type = 7z/.test(list.stdout)) throw new Error('native 7-Zip did not recognize the archive')
    if (!/Encrypted = \+/.test(list.stdout)) throw new Error('native 7-Zip reports no encryption')
    if (!/7zAES/.test(list.stdout)) throw new Error('native 7-Zip does not report 7zAES')

    const outDir = path.join(work, 'out')
    const extract = spawnSync(sevenZa, ['x', '-y', `-p${password}`, archivePath, `-o${outDir}`], {
      encoding: 'utf8',
      windowsHide: true,
    })
    if (extract.status !== 0) throw new Error(`7za extract failed: ${extract.stderr || extract.stdout}`)
    for (const [relative, data] of files) {
      const extracted = fs.readFileSync(path.join(outDir, relative))
      if (sha256(extracted) !== sha256(data)) throw new Error(`hash mismatch: ${relative}`)
    }

    const wrong = spawnSync(sevenZa, ['t', '-pWRONG', archivePath], {
      encoding: 'utf8',
      windowsHide: true,
    })
    if (wrong.status === 0) throw new Error('wrong password was accepted')

    console.log(`Cross-verification passed with: ${sevenZa}`)
    console.log(`Archive: ${archive.length} bytes, SHA-256 ${sha256(archive)}`)
    console.log(list.stdout
      .split('\n')
      .filter((line) => /^(Path|Method|Encrypted|Type) = /.test(line))
      .slice(0, 12)
      .join('\n'))
  } finally {
    fs.rmSync(work, { recursive: true, force: true })
  }
}

main().catch((error) => {
  console.error(error.message || error)
  process.exit(1)
})
