import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import manifest from '../../assets.manifest.json'
import { resolveAssetUrls } from '../../src/lib/assets'

function sha256(file: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
}

describe('asset manifest', () => {
  it('matches the pinned 7z-wasm files on disk', () => {
    const pkg = path.resolve('node_modules/7z-wasm')
    expect(sha256(path.join(pkg, manifest.sevenZipWasm.js.file))).toBe(
      manifest.sevenZipWasm.js.sha256,
    )
    expect(sha256(path.join(pkg, manifest.sevenZipWasm.wasm.file))).toBe(
      manifest.sevenZipWasm.wasm.sha256,
    )
  })

  it('matches the public SFX module', () => {
    const file = path.resolve('public/sfx/7z.sfx')
    expect(fs.statSync(file).size).toBe(manifest.sfx.size)
    expect(sha256(file)).toBe(manifest.sfx.sha256)
  })

  it('pins a browser-oriented 7z-wasm version', () => {
    const installed = JSON.parse(
      fs.readFileSync(path.resolve('node_modules/7z-wasm/package.json'), 'utf8'),
    )
    expect(installed.version).toBe(manifest.sevenZipWasm.packageVersion)
    expect(manifest.sevenZipWasm.packageVersion).toBe('1.2.0')
    expect(manifest.sevenZipWasm.upstreamVersion).toBe('24.09')
  })
})

describe('resolveAssetUrls', () => {
  it('resolves under the deployment directory', () => {
    const urls = resolveAssetUrls('https://example.test/web7z/')
    expect(urls.wasmJsUrl).toBe('https://example.test/web7z/wasm/7zz.es6.js')
    expect(urls.wasmBinaryUrl).toBe('https://example.test/web7z/wasm/7zz.wasm')
    expect(urls.sfxUrl).toBe('https://example.test/web7z/sfx/7z.sfx')
  })

  it('resolves when the document URL is an index.html file', () => {
    const urls = resolveAssetUrls('https://example.test/web7z/index.html?x=1')
    expect(urls.wasmJsUrl).toBe('https://example.test/web7z/wasm/7zz.es6.js')
    expect(urls.sfxUrl).toBe('https://example.test/web7z/sfx/7z.sfx')
  })
})
