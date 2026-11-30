import { expect, test } from '@playwright/test'
import { useChinese } from './ui'

test('app loads, opens security notes, renders both languages and does not log errors', async ({
  page,
}) => {
  const consoleErrors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  page.on('pageerror', (error) => consoleErrors.push(error.message))

  await useChinese(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Web7z' })).toBeVisible()
  await expect(page.getByText('所有文件均在本地处理，不会上传。')).toBeVisible()
  await expect(page.getByRole('button', { name: '选择文件', exact: true })).toBeVisible()

  await page.getByRole('button', { name: '安全说明' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('完全本地处理')
  await expect(dialog).toContainText('7z 原生加密')
  await dialog.getByRole('button', { name: '关闭', exact: true }).click()
  await expect(dialog).toBeHidden()

  await page.getByRole('button', { name: 'English' }).click()
  await expect(page.getByText('All files are processed locally. Nothing is uploaded.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Choose files', exact: true })).toBeVisible()

  await page.getByRole('button', { name: '中文' }).click()
  await expect(page.getByText('所有文件均在本地处理，不会上传。')).toBeVisible()

  expect(consoleErrors).toEqual([])
})
