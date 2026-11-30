import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { afterAll, describe, expect, it } from 'vitest'
import { inspectSfx } from '../../src/lib/sfx'
import { hasSevenZipMagic } from '../../src/lib/archive'
import {
  createArchiveWithWasm,
  extractWithWasm,
  findNativeSevenZip,
  listWithWasm,
  runSfx,
  sha256,
  type InputFile,
} from '../shared/sevenzip'

const PASSWORD = 'Integration-Pass-2026-中文 !@#'
const tempDirs: string[] = []

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'web7z-test-'))
  tempDirs.push(dir)
  return dir
}

const INPUTS: InputFile[] = [
  { path: 'hello.txt', data: Buffer.from('hello world\n') },
  { path: '中文 名称.txt', data: Buffer.from('中文内容\n') },
  { path: 'empty.bin', data: Buffer.alloc(0) },
  { path: 'sub/nested/deep.txt', data: Buffer.from('deep\n') },
  { path: 'sub/random.bin', data: Buffer.from(Array.from({ length: 2 * 1024 * 1024 }, (_, i) => i % 251)) },
]

afterAll(() => {
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true })
})

describe('7z-wasm archive creation', () => {
  it('creates an encrypted, header-encrypted archive with directories, Unicode and empty files', async () => {
    const { bytes } = await createArchiveWithWasm(INPUTS, { password: PASSWORD })
    expect(Buffer.from(bytes.subarray(0, 6)).toString('hex')).toBe('377abcaf271c')

    const extraction = await extractWithWasm(bytes, PASSWORD)
    expect(extraction.ok, extraction.error).toBe(true)
    for (const input of INPUTS) {
      expect(extraction.files[input.path], `missing ${input.path}`).toBeTruthy()
      expect(sha256(extraction.files[input.path])).toBe(sha256(input.data))
    }

    const wrong = await extractWithWasm(bytes, 'definitely-wrong', true)
    expect(wrong.ok).toBe(false)
  })

  it('lists the archive with the password and reports AES-256 + LZMA2', async () => {
    const { bytes } = await createArchiveWithWasm(INPUTS, { password: PASSWORD })
    const listing = await listWithWasm(bytes, PASSWORD)
    expect(listing.ok, listing.error).toBe(true)
    expect(listing.text).toContain('Type = 7z')
    expect(listing.text).toContain('7zAES')
    expect(listing.text).toContain('LZMA2')
    expect(listing.text).toContain('Encrypted = +')
  })

  it('creates and extracts an unencrypted archive without a password', async () => {
    const { bytes } = await createArchiveWithWasm(INPUTS, {
      password: '',
      encrypt: false,
    })
    const listing = await listWithWasm(bytes, '')
    expect(listing.ok, listing.error).toBe(true)
    expect(listing.text).not.toContain('7zAES')
    expect(listing.text).not.toContain('Encrypted = +')

    const extraction = await extractWithWasm(bytes, '')
    expect(extraction.ok, extraction.error).toBe(true)
    for (const input of INPUTS) {
      expect(sha256(extraction.files[input.path])).toBe(sha256(input.data))
    }
  })

  it('uses the Copy method at level 0', async () => {
    const { bytes } = await createArchiveWithWasm(INPUTS, { password: PASSWORD, level: 0 })
    const listing = await listWithWasm(bytes, PASSWORD)
    expect(listing.ok, listing.error).toBe(true)
    expect(listing.text).toContain('Method = Copy')
  })

  it('creates and decrypts archives at levels 1 and 9', async () => {
    for (const level of [1, 9] as const) {
      const { bytes } = await createArchiveWithWasm(INPUTS, { password: PASSWORD, level })
      const extraction = await extractWithWasm(bytes, PASSWORD)
      expect(extraction.ok, extraction.error).toBe(true)
      expect(sha256(extraction.files['hello.txt'])).toBe(sha256(INPUTS[0].data))
      expect(sha256(extraction.files['sub/random.bin'])).toBe(sha256(INPUTS[4].data))
    }
  })

  it('produces a readable archive with header encryption disabled', async () => {
    const { bytes } = await createArchiveWithWasm(INPUTS, {
      password: PASSWORD,
      encryptHeader: false,
    })
    const extraction = await extractWithWasm(bytes, PASSWORD)
    expect(extraction.ok, extraction.error).toBe(true)
    expect(Object.keys(extraction.files).length).toBe(INPUTS.length)
    expect(hasSevenZipMagic(bytes)).toBe(true)
  })
})

const nativeSevenZip = findNativeSevenZip()

describe.skipIf(!nativeSevenZip)('cross-verification with official 7-Zip CLI', () => {
  it('lists and extracts the WASM archive, and rejects a wrong password', async () => {
    const { bytes } = await createArchiveWithWasm(INPUTS, { password: PASSWORD })
    const dir = tempDir()
    const archivePath = path.join(dir, 'archive.7z')
    fs.writeFileSync(archivePath, bytes)
    const sevenZip = nativeSevenZip as string

    const list = spawnSync(sevenZip, ['l', '-slt', `-p${PASSWORD}`, archivePath], {
      encoding: 'utf8',
      windowsHide: true,
    })
    expect(list.status).toBe(0)
    expect(list.stdout).toContain('Type = 7z')
    expect(list.stdout).toContain('7zAES')
    expect(list.stdout).toContain('Encrypted = +')

    const outDir = path.join(dir, 'out')
    const extract = spawnSync(sevenZip, ['x', '-y', `-p${PASSWORD}`, archivePath, `-o${outDir}`], {
      encoding: 'utf8',
      windowsHide: true,
    })
    expect(extract.status).toBe(0)
    for (const input of INPUTS) {
      const extracted = fs.readFileSync(path.join(outDir, input.path))
      expect(sha256(extracted)).toBe(sha256(input.data))
    }

    const wrong = spawnSync(sevenZip, ['t', `-pWRONG`, archivePath], {
      encoding: 'utf8',
      windowsHide: true,
    })
    expect(wrong.status).not.toBe(0)

    // Header encryption: listing without any password must fail for -mhe=on.
    const noPassword = spawnSync(sevenZip, ['l', '-slt', archivePath], {
      encoding: 'utf8',
      windowsHide: true,
      input: '',
    })
    expect(noPassword.status).not.toBe(0)
  })

  it('shows file names without a password when header encryption is off', async () => {
    const { bytes } = await createArchiveWithWasm(INPUTS, {
      password: PASSWORD,
      encryptHeader: false,
    })
    const dir = tempDir()
    const archivePath = path.join(dir, 'plain-header.7z')
    fs.writeFileSync(archivePath, bytes)
    const result = spawnSync(nativeSevenZip as string, ['l', '-slt', archivePath], {
      encoding: 'utf8',
      windowsHide: true,
      input: '',
    })
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('hello.txt')
  })
})

describe.skipIf(process.platform !== 'win32')('SFX EXE integration', () => {
  it('wraps the encrypted archive and extracts it with a real Windows process', async () => {
    const { bytes } = await createArchiveWithWasm(INPUTS, { password: PASSWORD })
    const sfx = fs.readFileSync(path.resolve('public/sfx/7z.sfx'))
    const exe = Buffer.concat([sfx, Buffer.from(bytes)])
    const layout = inspectSfx(exe)
    expect(layout.pe.valid).toBe(true)
    expect(layout.pe.machine).toBe(0x014c)
    expect(layout.pe.subsystem).toBe(2)
    expect(layout.archiveOffset).toBe(sfx.length)

    const dir = tempDir()
    const exePath = path.join(dir, 'bundle.exe')
    fs.writeFileSync(exePath, exe)
    const outDir = path.join(dir, 'out')
    fs.mkdirSync(outDir)
    const result = runSfx(exePath, PASSWORD, outDir)
    expect(result.status, result.stderr).toBe(0)
    for (const input of INPUTS) {
      const extracted = fs.readFileSync(path.join(outDir, input.path))
      expect(sha256(extracted)).toBe(sha256(input.data))
    }

    // -y also suppresses message boxes, so a wrong password exits non-zero
    // without waiting for user input and writes nothing.
    const wrongDir = path.join(dir, 'wrong')
    fs.mkdirSync(wrongDir)
    const wrong = runSfx(exePath, 'wrong-password', wrongDir)
    expect(wrong.status).not.toBe(0)
    expect(fs.readdirSync(wrongDir)).toEqual([])
  })

  it('wraps an unencrypted archive and extracts without a password', async () => {
    const { bytes } = await createArchiveWithWasm(INPUTS, { password: '', encrypt: false })
    const sfx = fs.readFileSync(path.resolve('public/sfx/7z.sfx'))
    const exe = Buffer.concat([sfx, Buffer.from(bytes)])
    const dir = tempDir()
    const exePath = path.join(dir, 'plain.exe')
    fs.writeFileSync(exePath, exe)
    const outDir = path.join(dir, 'out')
    fs.mkdirSync(outDir)
    const result = runSfx(exePath, '', outDir)
    expect(result.status, result.stderr).toBe(0)
    for (const input of INPUTS) {
      expect(sha256(fs.readFileSync(path.join(outDir, input.path)))).toBe(sha256(input.data))
    }
  })
})
