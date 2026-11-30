import { expect, test } from '@playwright/test'

test('adds files by drag and drop, removes one file, and clears the list', async ({ page }) => {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('web7z.locale', 'zh')
    } catch {
      // ignore
    }
  })
  await page.goto('/')

  // Synthetic drop exercises the same DataTransfer path as a real drag/drop.
  await page.evaluate(() => {
    const transfer = new DataTransfer()
    transfer.items.add(
      new File(['dropped content\n'], '拖放 文件.txt', { type: 'text/plain' }),
    )
    const zone = document.querySelector('.drop-zone')
    if (!zone) throw new Error('drop zone missing')
    zone.dispatchEvent(
      new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }),
    )
  })
  await expect(page.locator('.file-summary')).toContainText('1 个文件')
  await expect(page.locator('.file-path')).toContainText('拖放 文件.txt')

  await page.locator('input[type="file"]').first().setInputFiles([
    { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('a\n') },
    { name: 'b.txt', mimeType: 'text/plain', buffer: Buffer.from('b\n') },
  ])
  await expect(page.locator('.file-summary')).toContainText('3 个文件')

  await page.locator('.file-row .icon-button').first().click()
  await expect(page.locator('.file-summary')).toContainText('2 个文件')

  await page.getByRole('button', { name: '清空' }).click()
  await expect(page.locator('.file-summary')).toContainText('尚未选择文件')
  await expect(page.locator('.file-row')).toHaveCount(0)
})

test('blocks generation when the passwords do not match', async ({ page }) => {
  await page.goto('/')
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles([{ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('a') }])
  await page.locator('#password').fill('first-password')
  await page.locator('#confirm-password').fill('second-password')
  await expect(page.locator('.settings-card').getByText('Passwords do not match')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Create archive' })).toBeDisabled()
})
