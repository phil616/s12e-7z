import { expect, test } from '@playwright/test'
import { useChinese } from './ui'

test('enforces the configurable input size limit before reading file contents', async ({ page }) => {
  await useChinese(page)
  await page.goto('/?maxSizeMb=1')
  await expect(page.locator('.drop-limit')).toContainText('1.00 MiB')

  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles([
      {
        name: 'too-big.bin',
        mimeType: 'application/octet-stream',
        buffer: Buffer.alloc(2 * 1024 * 1024, 7),
      },
    ])
  await expect(page.locator('.file-alert')).toContainText('超过 1.00 MiB 上限')
  await expect(page.getByRole('button', { name: '开始生成' })).toBeDisabled()
})

test('generates 128-bit and 256-bit random passwords through Web Crypto', async ({ page }) => {
  await useChinese(page)
  await page.goto('/')
  await page.getByRole('button', { name: '随机 128 位' }).click()
  const password128 = await page.locator('#password').inputValue()
  expect(password128).toHaveLength(22)
  expect(await page.locator('#confirm-password').inputValue()).toBe(password128)
  expect(password128).toMatch(/^[A-Za-z0-9_-]+$/)

  const eye = page.locator('#password').locator('xpath=..').locator('.el-input__password')
  await eye.click()
  await expect(page.locator('#password')).toHaveAttribute('type', 'text')
  await eye.click()
  await expect(page.locator('#password')).toHaveAttribute('type', 'password')

  await page.getByRole('button', { name: '随机 256 位' }).click()
  const password256 = await page.locator('#password').inputValue()
  expect(password256).toHaveLength(43)
  expect(password256).not.toBe(password128)
  expect(await page.locator('#confirm-password').inputValue()).toBe(password256)
})

test('cancels a running task and terminates its worker', async ({ page }) => {
  await useChinese(page)
  await page.goto('/')
  const large = Buffer.alloc(48 * 1024 * 1024)
  for (let index = 0; index < large.length; index += 4096) {
    large[index] = index % 251
  }
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles([
      { name: 'large-random.bin', mimeType: 'application/octet-stream', buffer: large },
    ])
  await expect(page.locator('.file-summary')).toContainText('1 个文件')
  await page.locator('#password').fill('Cancel-Pass-2026')
  await page.locator('#confirm-password').fill('Cancel-Pass-2026')

  await page.getByRole('button', { name: '开始生成' }).click()
  const cancelButton = page.getByRole('button', { name: '取消任务' })
  await expect(cancelButton).toBeVisible({ timeout: 10_000 })
  await cancelButton.click()
  await expect(page.locator('.task-card')).toContainText('已取消')
  await expect(page.locator('.result-descriptions')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '下载文件' })).toHaveCount(0)
})
