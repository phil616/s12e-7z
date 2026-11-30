import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { extractWithWasm, listWithWasm, sha256 } from '../shared/sevenzip'
import {
  downloadTo,
  fillPassword,
  setEncryption,
  setSourceType,
  startAndWait,
  useChinese,
} from './ui'

const PASSWORD = 'Modes-Pass-2026-中文'
const SINGLE = {
  name: '单文件 测试.txt',
  mimeType: 'text/plain',
  buffer: Buffer.from('single mode content\n'),
}

test('supports single file and folder, with and without encryption', async ({ page }, testInfo) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'web7z-modes-'))
  try {
    fs.mkdirSync(path.join(root, '子目录', '深层'), { recursive: true })
    fs.writeFileSync(path.join(root, '顶层.txt'), 'top\n')
    fs.writeFileSync(path.join(root, '子目录', '深层', '中文 文件.txt'), 'deep 中文\n')
    fs.writeFileSync(path.join(root, '子目录', 'empty.bin'), Buffer.alloc(0))
    const deepText = fs.readFileSync(path.join(root, '子目录', '深层', '中文 文件.txt'))

    await useChinese(page)
    await page.goto('/')

    // 1) single file, no encryption
    await setSourceType(page, '单文件')
    await setEncryption(page, false)
    await page.locator('input[type="file"]').first().setInputFiles([SINGLE])
    await page.locator('#output-name').fill('single-plain')
    await startAndWait(page)
    const singlePlain = await downloadTo(page, testInfo.outputPath('single-plain.7z'))
    expect((await listWithWasm(singlePlain, '')).text).not.toContain('7zAES')
    const singlePlainExtract = await extractWithWasm(singlePlain, '')
    expect(singlePlainExtract.ok, singlePlainExtract.error).toBe(true)
    expect(sha256(singlePlainExtract.files[SINGLE.name])).toBe(sha256(SINGLE.buffer))

    // 2) single file, encrypted
    await page.getByRole('button', { name: '新建任务' }).click()
    await setEncryption(page, true)
    await fillPassword(page, PASSWORD)
    await page.locator('#output-name').fill('single-encrypted')
    await startAndWait(page)
    const singleEncrypted = await downloadTo(page, testInfo.outputPath('single-encrypted.7z'))
    const singleEncryptedExtract = await extractWithWasm(singleEncrypted, PASSWORD)
    expect(singleEncryptedExtract.ok, singleEncryptedExtract.error).toBe(true)
    expect(sha256(singleEncryptedExtract.files[SINGLE.name])).toBe(sha256(SINGLE.buffer))
    expect((await extractWithWasm(singleEncrypted, 'wrong-password', true)).ok).toBe(false)

    // 3) folder, no encryption
    await setSourceType(page, '目录')
    await setEncryption(page, false)
    await page.locator('input[webkitdirectory]').setInputFiles(root)
    await expect(page.locator('.file-summary')).toContainText('3 个文件')
    await page.locator('#output-name').fill('folder-plain')
    await startAndWait(page)
    const folderPlain = await downloadTo(page, testInfo.outputPath('folder-plain.7z'))
    expect((await listWithWasm(folderPlain, '')).text).not.toContain('7zAES')
    const folderPlainExtract = await extractWithWasm(folderPlain, '')
    expect(folderPlainExtract.ok, folderPlainExtract.error).toBe(true)
    const deepKey = Object.keys(folderPlainExtract.files).find((key) =>
      key.endsWith('子目录/深层/中文 文件.txt'),
    )
    expect(deepKey, Object.keys(folderPlainExtract.files).join('\n')).toBeTruthy()
    expect(sha256(folderPlainExtract.files[deepKey as string])).toBe(sha256(deepText))

    // 4) folder, encrypted
    await page.getByRole('button', { name: '新建任务' }).click()
    await setEncryption(page, true)
    await fillPassword(page, PASSWORD)
    await page.locator('#output-name').fill('folder-encrypted')
    await startAndWait(page)
    const folderEncrypted = await downloadTo(page, testInfo.outputPath('folder-encrypted.7z'))
    const folderEncryptedExtract = await extractWithWasm(folderEncrypted, PASSWORD)
    expect(folderEncryptedExtract.ok, folderEncryptedExtract.error).toBe(true)
    expect(
      Object.keys(folderEncryptedExtract.files).some((key) =>
        key.endsWith('子目录/深层/中文 文件.txt'),
      ),
    ).toBe(true)
    expect((await extractWithWasm(folderEncrypted, 'wrong-password', true)).ok).toBe(false)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
