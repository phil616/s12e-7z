#!/usr/bin/env node
/**
 * Re-downloads the official 7-Zip 26.06 x64 GUI SFX module (7z.sfx) from the
 * official GitHub release, verifies the published installer SHA-256, extracts
 * `7z.sfx` with the pinned 7z-wasm build, and verifies the extracted module.
 *
 * This script is only needed to reproduce/refresh public/sfx/7z.sfx. The module
 * is committed to the repository so normal builds are offline.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'assets.manifest.json'), 'utf8'))
const sfx = manifest.sfx
const cacheDir = path.join(root, '.cache')
const installerPath = path.join(cacheDir, '7z2606-x64.exe')
const outPath = path.join(root, 'public/sfx/7z.sfx')

const require = createRequire(import.meta.url)
const SevenZip = require('7z-wasm')
const pkgDir = path.dirname(require.resolve('7z-wasm/package.json'))

function sha256(data) {
  return crypto.createHash('sha256').update(data).digest('hex')
}

async function downloadInstaller() {
  if (fs.existsSync(installerPath)) {
    const existing = fs.readFileSync(installerPath)
    if (sha256(existing) === sfx.installerSha256) {
      console.log('Using cached official installer (hash verified).')
      return existing
    }
    console.log('Cached installer hash mismatch; downloading again.')
  }
  fs.mkdirSync(cacheDir, { recursive: true })
  console.log(`Downloading ${sfx.sourceInstaller}`)
  const response = await fetch(sfx.sourceInstaller, { redirect: 'follow' })
  if (!response.ok) throw new Error(`Download failed: HTTP ${response.status}`)
  const data = Buffer.from(await response.arrayBuffer())
  const actual = sha256(data)
  if (actual !== sfx.installerSha256) {
    throw new Error(
      `Official installer SHA-256 mismatch.\n  expected ${sfx.installerSha256}\n  actual   ${actual}`,
    )
  }
  fs.writeFileSync(installerPath, data)
  console.log('Official installer hash verified.')
  return data
}

async function main() {
  const installer = await downloadInstaller()
  const module = await SevenZip({
    locateFile: (file) => path.join(pkgDir, file),
    print: () => {},
    printErr: (line) => console.error(line),
  })
  module.FS.mkdir('/in')
  module.FS.mkdir('/out')
  module.FS.writeFile('/in/setup.exe', installer)
  let status
  try {
    status = module.callMain(['e', '/in/setup.exe', sfx.module, '-o/out', '-y'])
  } catch (error) {
    throw new Error(`7z-wasm failed to extract ${sfx.module}: ${String(error)}`)
  }
  if (status !== 0) throw new Error(`7z-wasm exited with ${status}`)
  const extracted = Buffer.from(module.FS.readFile(`/out/${sfx.module}`))
  const actual = sha256(extracted)
  if (actual !== sfx.sha256 || extracted.length !== sfx.size) {
    throw new Error(
      `Extracted ${sfx.module} does not match the pinned module.\n` +
        `  expected ${sfx.sha256} (${sfx.size} bytes)\n  actual   ${actual} (${extracted.length} bytes)`,
    )
  }
  fs.mkdirSync(path.dirname(outPath), { recursive: true })
  fs.writeFileSync(outPath, extracted)
  console.log(`Wrote ${path.relative(root, outPath)} (${extracted.length} bytes, SHA-256 ${actual}).`)
  console.log('Now run: node scripts/verify-assets.mjs')
}

main().catch((error) => {
  console.error(error.message || error)
  process.exit(1)
})
