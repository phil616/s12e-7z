import fs from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { inspectSfx } from '../../src/lib/sfx'
import { extractWithWasm, runSfx, sha256 } from '../shared/sevenzip'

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

async function useChinese(page: import('@playwright/test').Page): Promise<void> {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('web7z.locale', 'zh')
    } catch {
      // ignore
    }
  })
}

async function fillPassword(page: import('@playwright/test').Page, value: string): Promise<void> {
  await page.locator('#password').fill(value)
  await page.locator('#confirm-password').fill(value)
}

async function chooseFormat(page: import('@playwright/test').Page, format: '7z' | 'exe'): Promise<void> {
  await page.locator(`input[name="format"][value="${format}"]`).check({ force: true })
}

test.describe('archive generation', () => {
  test('creates an encrypted 7z with Unicode and empty files, downloads and decrypts it', async ({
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
    await page.locator('input[type="file"]').first().setInputFiles(FILES)
    await expect(page.locator('.file-summary')).toContainText('4 个文件')

    await fillPassword(page, PASSWORD)
    await page.locator('#output-name').fill('e2e-archive')
    await page.getByRole('button', { name: '开始生成' }).click()

    await expect(page.locator('.task-card')).toContainText('生成完成', { timeout: 120_000 })
    await expect(page.locator('.result-grid')).toContainText('e2e-archive.7z')

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: '下载文件' }).click(),
    ])
    expect(download.suggestedFilename()).toBe('e2e-archive.7z')
    const archivePath = testInfo.outputPath('e2e-archive.7z')
    await download.saveAs(archivePath)
    const archive = fs.readFileSync(archivePath)

    expect(archive.subarray(0, 6).toString('hex')).toBe('377abcaf271c')
    const extraction = await extractWithWasm(archive, PASSWORD)
    expect(extraction.ok, extraction.error).toBe(true)
    for (const file of FILES) {
      const extracted = extraction.files[file.name]
      expect(extracted, `missing ${file.name}`).toBeTruthy()
      expect(sha256(extracted)).toBe(sha256(file.buffer))
    }

    const testMode = await extractWithWasm(archive, PASSWORD, true)
    expect(testMode.ok, testMode.error).toBe(true)
    const wrongPassword = await extractWithWasm(archive, 'not-the-password', true)
    expect(wrongPassword.ok).toBe(false)

    // A second task on the same page must work (fresh worker + WASM instance).
    await page.getByRole('button', { name: '开始生成' }).click()
    await expect(page.locator('.task-card')).toContainText('生成完成', { timeout: 120_000 })
    const [secondDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: '下载文件' }).click(),
    ])
    const secondPath = testInfo.outputPath('e2e-archive-2.7z')
    await secondDownload.saveAs(secondPath)
    const second = await extractWithWasm(fs.readFileSync(secondPath), PASSWORD, true)
    expect(second.ok, second.error).toBe(true)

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

  test('creates a Windows SFX EXE that extracts on real Windows', async ({ page }, testInfo) => {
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
    await expect(page.locator('input[name="format"][value="exe"]')).toBeChecked()
    await expect(page.getByText('生成的 EXE 没有 Authenticode 签名', { exact: false })).toBeVisible()

    await page.getByRole('button', { name: '开始生成' }).click()
    await expect(page.locator('.task-card')).toContainText('生成完成', { timeout: 120_000 })

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: '下载文件' }).click(),
    ])
    expect(download.suggestedFilename()).toBe('e2e-sfx.exe')
    const exePath = testInfo.outputPath('e2e-sfx.exe')
    await download.saveAs(exePath)
    const exe = fs.readFileSync(exePath)

    expect(exe.subarray(0, 2).toString('ascii')).toBe('MZ')
    const layout = inspectSfx(exe)
    expect(layout.pe.valid).toBe(true)
    expect(layout.pe.subsystem).toBe(2)
    expect(layout.pe.machine).toBe(0x014c)
    expect(layout.archiveOffset).toBe(214016)
    expect(layout.archiveMagicValid).toBe(true)

    const wrongPassword = await extractWithWasm(exe, 'wrong-password', true)
    expect(wrongPassword.ok).toBe(false)

    const outDir = testInfo.outputPath('sfx-extracted')
    fs.mkdirSync(outDir, { recursive: true })
    const result = runSfx(exePath, PASSWORD, outDir)
    expect(result.status, `stderr: ${result.stderr}`).toBe(0)
    const extractedPath = path.join(outDir, 'document.pdf')
    expect(fs.existsSync(extractedPath)).toBe(true)
    expect(sha256(fs.readFileSync(extractedPath))).toBe(sha256(pdf))
  })
})
