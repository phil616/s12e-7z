import { expect, test } from '@playwright/test'

test('app loads, renders both languages and does not log errors', async ({ page }) => {
  const consoleErrors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  page.on('pageerror', (error) => consoleErrors.push(error.message))

  await page.addInitScript(() => {
    try {
      localStorage.setItem('web7z.locale', 'zh')
    } catch {
      // ignore
    }
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Web7z' })).toBeVisible()
  await expect(page.getByText('所有文件均在本地处理，不会上传。')).toBeVisible()
  await expect(page.getByRole('button', { name: '选择文件', exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'English' }).click()
  await expect(page.getByText('All files are processed locally. Nothing is uploaded.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Choose files', exact: true })).toBeVisible()

  await page.getByRole('button', { name: '中文' }).click()
  await expect(page.getByText('所有文件均在本地处理，不会上传。')).toBeVisible()

  expect(consoleErrors).toEqual([])
})
