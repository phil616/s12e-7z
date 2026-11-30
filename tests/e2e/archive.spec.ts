import fs from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { inspectSfx } from '../../src/lib/sfx'
import { extractWithWasm, runSfx, sha256 } from '../shared/sevenzip'
import {
  chooseFormat,
  downloadTo,
  fillPassword,
  setSourceType,
  startAndWait,
  useChinese,
} from './ui'

const PASSWORD = 'E2E-Pass-2026-中文'
const FILES = [
  { name: 'hello.txt', mimeType: 'text/plain', buffer: Buffer.from('hello world\n') },
  {
    name: '中文 名称.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('中文内容 with spaces\n'),
  },
  { name: 'empty.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(0) },
  {
    name: 'random.bin',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from(Array.from({ length: 4096 }, (_, index) => (index * 31) % 256)),
  },
]

test('creates a multi-file encrypted 7z, downloads it and supports consecutive tasks', async ({
  page,
}, testInfo) => {
  const consoleErrors: string[] = []
  const requests: { url: string; method: string; body: string | null }[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  page.on('pageerror', (error) => consoleErrors.push(error.message))
  page.on('request', (request) => {
    requests.push({
      url: request.url(),
      method: request.method(),
      body: request.postData(),
    })
  })

  await useChinese(page)
  await page.goto('/')
  await setSourceType(page, '多文件')
  await page.locator('input[type="file"]').first().setInputFiles(FILES)
  await expect(page.locator('.file-summary')).toContainText('4 个文件')

  await fillPassword(page, PASSWORD)
  await page.locator('#output-name').fill('multi-encrypted')
  await startAndWait(page)
  const archive = await downloadTo(page, testInfo.outputPath('multi-encrypted.7z'))

  expect(archive.subarray(0, 6).toString('hex')).toBe('377abcaf271c')
  const extraction = await extractWithWasm(archive, PASSWORD)
  expect(extraction.ok, extraction.error).toBe(true)
  for (const file of FILES) {
    expect(sha256(extraction.files[file.name])).toBe(sha256(file.buffer))
  }
  expect((await extractWithWasm(archive, 'not-the-password', true)).ok).toBe(false)

  // A second task on the same page must create a fresh worker/archive.
  await page.locator('#output-name').fill('multi-encrypted-2')
  await startAndWait(page)
  const second = await downloadTo(page, testInfo.outputPath('multi-encrypted-2.7z'))
  expect((await extractWithWasm(second, PASSWORD, true)).ok).toBe(true)

  const origin = new URL(page.url()).origin
  expect(
    requests.every((request) => request.method === 'GET' || request.method === 'HEAD'),
    'no POST/PUT requests are allowed',
  ).toBe(true)
  for (const request of requests) {
    expect(new URL(request.url).origin, `external request: ${request.url}`).toBe(origin)
    expect(request.body ?? '').not.toContain(PASSWORD)
  }
  expect(consoleErrors).toEqual([])
})

test('creates an encrypted Windows SFX EXE that extracts on real Windows', async ({
  page,
}, testInfo) => {
  test.skip(process.platform !== 'win32', 'real EXE execution requires Windows')

  const pdf = Buffer.from(
    '%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n',
  )
  await useChinese(page)
  await page.goto('/')
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles([{ name: 'document.pdf', mimeType: 'application/pdf', buffer: pdf }])
  await expect(page.locator('.file-summary')).toContainText('1 个文件')

  await fillPassword(page, PASSWORD)
  await page.locator('#output-name').fill('e2e-sfx')
  await chooseFormat(page, 'exe')
  await expect(page.getByText('生成的 EXE 没有 Authenticode 签名', { exact: false })).toBeVisible()

  await startAndWait(page)
  const exe = await downloadTo(page, testInfo.outputPath('e2e-sfx.exe'))

  expect(exe.subarray(0, 2).toString('ascii')).toBe('MZ')
  const layout = inspectSfx(exe)
  expect(layout.pe.valid).toBe(true)
  expect(layout.pe.subsystem).toBe(2)
  expect(layout.pe.machine).toBe(0x014c)
  expect(layout.archiveOffset).toBe(214016)
  expect(layout.archiveMagicValid).toBe(true)

  expect((await extractWithWasm(exe, 'wrong-password', true)).ok).toBe(false)

  const outDir = testInfo.outputPath('sfx-extracted')
  fs.mkdirSync(outDir, { recursive: true })
  const result = runSfx(path.join(testInfo.outputPath(), 'e2e-sfx.exe'), PASSWORD, outDir)
  expect(result.status, `stderr: ${result.stderr}`).toBe(0)
  const extractedPath = path.join(outDir, 'document.pdf')
  expect(fs.existsSync(extractedPath)).toBe(true)
  expect(sha256(fs.readFileSync(extractedPath))).toBe(sha256(pdf))
})
