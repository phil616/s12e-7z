import fs from 'node:fs'
import { expect, type Page } from '@playwright/test'

export async function useChinese(page: Page): Promise<void> {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('web7z.locale', 'zh')
    } catch {
      // ignore
    }
  })
}

export async function setSourceType(
  page: Page,
  label: '单文件' | '多文件' | '目录',
): Promise<void> {
  await page.locator('.settings-card .mode-group').first().getByText(label, { exact: true }).click()
}

export async function chooseFormat(page: Page, format: '7z' | 'exe'): Promise<void> {
  const label = format === 'exe' ? 'Windows EXE' : '标准 7z'
  await page.locator('.settings-card .mode-group').nth(1).getByText(label, { exact: true }).click()
}

export async function setEncryption(page: Page, enabled: boolean): Promise<void> {
  const control = page.locator('.encrypt-row .el-switch')
  const checked = await control.evaluate((element) => element.classList.contains('is-checked'))
  if (checked !== enabled) await control.click()
  if (enabled) {
    await expect(control).toHaveClass(/is-checked/)
  } else {
    await expect(control).not.toHaveClass(/is-checked/)
  }
}

export async function fillPassword(page: Page, password: string): Promise<void> {
  await page.locator('#password').fill(password)
  await page.locator('#confirm-password').fill(password)
}

export async function startAndWait(page: Page): Promise<void> {
  await expect(page.getByText('生成完成', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: '开始生成' }).click()
  await expect(page.getByText('生成完成', { exact: true })).toBeVisible({ timeout: 120_000 })
}

export async function downloadTo(page: Page, target: string): Promise<Buffer> {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '下载文件' }).click(),
  ])
  await download.saveAs(target)
  return fs.readFileSync(target)
}
