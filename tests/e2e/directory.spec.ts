import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { extractWithWasm, sha256 } from '../shared/sevenzip'

const PASSWORD = 'Directory-Pass-2026-中文'

test('archives a multi-level directory with relative paths and Chinese names', async ({
  page,
}, testInfo) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'web7z-dir-'))
  try {
    fs.mkdirSync(path.join(root, '子目录', '深层'), { recursive: true })
    fs.writeFileSync(path.join(root, 'top.txt'), 'top level\n')
    fs.writeFileSync(path.join(root, '子目录', 'a.txt'), 'a\n')
    fs.writeFileSync(path.join(root, '子目录', '深层', '中文 文件.txt'), 'deep 中文\n')
    fs.writeFileSync(path.join(root, '子目录', 'empty.bin'), Buffer.alloc(0))

    await page.addInitScript(() => {
      try {
        localStorage.setItem('web7z.locale', 'zh')
      } catch {
        // ignore
      }
    })
    await page.goto('/')
    await page.locator('input[webkitdirectory]').setInputFiles(root)
    await expect(page.locator('.file-summary')).toContainText('4 个文件')

    const shownPaths = await page.locator('.file-path').allTextContents()
    expect(shownPaths.some((value) => value.endsWith('子目录/深层/中文 文件.txt'))).toBe(true)

    await page.locator('#password').fill(PASSWORD)
    await page.locator('#confirm-password').fill(PASSWORD)
    await page.locator('#output-name').fill('directory-archive')
    await page.getByRole('button', { name: '开始生成' }).click()
    await expect(page.locator('.task-card')).toContainText('生成完成', { timeout: 120_000 })

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: '下载文件' }).click(),
    ])
    const archivePath = testInfo.outputPath('directory-archive.7z')
    await download.saveAs(archivePath)

    const extraction = await extractWithWasm(fs.readFileSync(archivePath), PASSWORD)
    expect(extraction.ok, extraction.error).toBe(true)
    const paths = Object.keys(extraction.files)
    const deep = paths.find((value) => value.endsWith('子目录/深层/中文 文件.txt'))
    expect(deep, paths.join('\n')).toBeTruthy()
    expect(sha256(extraction.files[deep as string])).toBe(
      sha256(Buffer.from('deep 中文\n')),
    )
    expect(paths.some((value) => value.endsWith('top.txt'))).toBe(true)
    expect(paths.some((value) => value.endsWith('子目录/empty.bin'))).toBe(true)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
