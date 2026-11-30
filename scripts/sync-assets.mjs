#!/usr/bin/env node
/**
 * Copies the pinned 7z-wasm browser artifacts from node_modules into public/wasm
 * and verifies every third-party binary against assets.manifest.json.
 *
 * Usage:
 *   node scripts/sync-assets.mjs          # verify + copy (idempotent)
 *   node scripts/sync-assets.mjs --check  # verify only, never write
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const manifestPath = path.join(root, 'assets.manifest.json')
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
const checkOnly = process.argv.includes('--check')
const require = createRequire(import.meta.url)

const failures = []

function sha256(data) {
  return crypto.createHash('sha256').update(data).digest('hex')
}

function verifyFile(file, expected, label) {
  if (!fs.existsSync(file)) {
    failures.push(`${label}: missing file ${path.relative(root, file)}`)
    return false
  }
  const actual = sha256(fs.readFileSync(file))
  if (actual !== expected) {
    failures.push(`${label}: SHA-256 mismatch\n  expected ${expected}\n  actual   ${actual}`)
    return false
  }
  return true
}

function copyPinned(source, destination, expected, label) {
  if (!verifyFile(source, expected, label)) return
  if (checkOnly) return
  fs.mkdirSync(path.dirname(destination), { recursive: true })
  fs.copyFileSync(source, destination)
}

let pkgDir
try {
  const pkgJsonPath = require.resolve('7z-wasm/package.json')
  pkgDir = path.dirname(pkgJsonPath)
  const installed = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'))
  const wanted = manifest.sevenZipWasm
  if (installed.version !== wanted.packageVersion) {
    failures.push(
      `7z-wasm version mismatch: installed ${installed.version}, pinned ${wanted.packageVersion}`,
    )
  }
} catch (error) {
  failures.push(`7z-wasm is not installed: ${error.message}. Run pnpm install --frozen-lockfile.`)
}

if (pkgDir) {
  const wz = manifest.sevenZipWasm
  const srcJs = path.join(pkgDir, wz.js.file)
  const srcWasm = path.join(pkgDir, wz.wasm.file)
  copyPinned(srcJs, path.join(root, 'public/wasm', wz.js.file), wz.js.sha256, '7z-wasm JS')
  copyPinned(srcWasm, path.join(root, 'public/wasm', wz.wasm.file), wz.wasm.sha256, '7z-wasm WASM')
}

const sfx = manifest.sfx
const sfxPath = path.join(root, 'public/sfx', sfx.module)
if (
  verifyFile(sfxPath, sfx.sha256, 'Windows SFX module') &&
  fs.statSync(sfxPath).size !== sfx.size
) {
  failures.push(`Windows SFX module: unexpected size ${fs.statSync(sfxPath).size} (want ${sfx.size})`)
}

if (failures.length) {
  console.error('\nAsset verification failed:\n')
  for (const failure of failures) console.error(` - ${failure}`)
  console.error('\nSee assets.manifest.json and DEPENDENCIES.md.')
  process.exit(1)
}

const wz = manifest.sevenZipWasm
const sfxInfo = manifest.sfx
console.log(`7z-wasm ${wz.packageVersion} (7-Zip ${wz.upstreamVersion}): JS + WASM verified`)
console.log(`7z.sfx ${sfxInfo.version} (${sfxInfo.architecture}, ${sfxInfo.size} bytes): verified`)
if (!checkOnly) {
  console.log('Assets ready: public/wasm/{7zz.es6.js,7zz.wasm}, public/sfx/7z.sfx')
}
