#!/usr/bin/env node
/**
 * Downloads the official 7-Zip 26.06 Extra package and extracts x64/7za.exe to
 * .tools/7za.exe for optional native cross-verification (`pnpm test`).
 *
 * This tool is not part of the web application or dist/.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'assets.manifest.json'), 'utf8'))
const tool = manifest.testTools.sevenZa
const cacheDir = path.join(root, '.cache')
const archivePath = path.join(cacheDir, '7z2606-extra.7z')
const outDir = path.join(root, '.tools')
const outPath = path.join(outDir, '7za.exe')

const require = createRequire(import.meta.url)
const SevenZip = require('7z-wasm')
const pkgDir = path.dirname(require.resolve('7z-wasm/package.json'))

function sha256(data) {
  return crypto.createHash('sha256').update(data).digest('hex')
}

async function main() {
  let archive
  if (fs.existsSync(archivePath)) {
    archive = fs.readFileSync(archivePath)
    if (sha256(archive) !== tool.archiveSha256) {
      console.log('Cached Extra archive hash mismatch; downloading again.')
      archive = null
    }
  }
  if (!archive) {
    fs.mkdirSync(cacheDir, { recursive: true })
    console.log(`Downloading ${tool.sourceArchive}`)
    const response = await fetch(tool.sourceArchive, { redirect: 'follow' })
    if (!response.ok) throw new Error(`Download failed: HTTP ${response.status}`)
    archive = Buffer.from(await response.arrayBuffer())
    const actual = sha256(archive)
    if (actual !== tool.archiveSha256) {
      throw new Error(`Extra archive SHA-256 mismatch.\n  expected ${tool.archiveSha256}\n  actual   ${actual}`)
    }
    fs.writeFileSync(archivePath, archive)
  }
  console.log('Official 7-Zip Extra archive hash verified.')

  const module = await SevenZip({
    locateFile: (file) => path.join(pkgDir, file),
    print: () => {},
    printErr: (line) => console.error(line),
  })
  module.FS.mkdir('/in')
  module.FS.mkdir('/out')
  module.FS.writeFile('/in/extra.7z', archive)
  let status
  try {
    status = module.callMain(['e', '/in/extra.7z', tool.member, '-o/out', '-y'])
  } catch (error) {
    throw new Error(`7z-wasm failed to extract ${tool.member}: ${String(error)}`)
  }
  if (status !== 0) throw new Error(`7z-wasm exited with ${status}`)
  const extracted = Buffer.from(module.FS.readFile('/out/7za.exe'))
  const actual = sha256(extracted)
  if (actual !== tool.sha256 || extracted.length !== tool.size) {
    throw new Error(
      `Extracted 7za.exe mismatch.\n  expected ${tool.sha256} (${tool.size} bytes)\n  actual   ${actual} (${extracted.length} bytes)`,
    )
  }
  fs.mkdirSync(outDir, { recursive: true })
  fs.writeFileSync(outPath, extracted)
  console.log(`Wrote ${path.relative(root, outPath)} (SHA-256 ${actual}).`)
  console.log('`pnpm test` will now cross-verify WASM archives with the official 7-Zip 26.06 CLI.')
  if (process.platform !== 'win32') {
    console.log('Note: 7za.exe is a Windows binary; cross-verification is skipped on this platform.')
  }
}

main().catch((error) => {
  console.error(error.message || error)
  process.exit(1)
})
