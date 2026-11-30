import { expect, test } from '@playwright/test'
import { setSourceType, useChinese } from './ui'

test('adds files by drag and drop, removes one file, and clears the list', async ({ page }) => {
  await useChinese(page)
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
  await expect(page.locator('.file-table')).toContainText('拖放 文件.txt')

  await setSourceType(page, '多文件')
  await expect(page.locator('.file-summary')).toContainText('尚未选择文件')

  await page.locator('input[type="file"]').first().setInputFiles([
    { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('a\n') },
    { name: 'b.txt', mimeType: 'text/plain', buffer: Buffer.from('b\n') },
  ])
  await expect(page.locator('.file-summary')).toContainText('2 个文件')

  await page.locator('.file-table .el-button').first().click()
  await expect(page.locator('.file-summary')).toContainText('1 个文件')

  await page.getByRole('button', { name: '清空' }).click()
  await expect(page.locator('.file-summary')).toContainText('尚未选择文件')
  await expect(page.locator('.file-table')).toHaveCount(0)
})

test('blocks generation when the passwords do not match', async ({ page }) => {
  await useChinese(page)
  await page.goto('/')
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles([{ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('a') }])
  await page.locator('#password').fill('first-password')
  await page.locator('#confirm-password').fill('second-password')
  await expect(page.locator('.settings-card').getByText('两次输入的密码不一致')).toBeVisible()
  await expect(page.getByRole('button', { name: '开始生成' })).toBeDisabled()
})
