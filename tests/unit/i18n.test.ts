import { describe, expect, it } from 'vitest'
import { messages } from '../../src/lib/i18n'

function flatten(value: unknown, prefix = ''): string[] {
  if (value === null || typeof value !== 'object') return [prefix]
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
    flatten(child, prefix ? `${prefix}.${key}` : key),
  )
}

describe('i18n messages', () => {
  it('has exactly the same keys in Chinese and English', () => {
    expect(flatten(messages.en).sort()).toEqual(flatten(messages.zh).sort())
  })

  it('covers every archive error code', () => {
    const expected = [
      'NO_FILES',
      'FILE_TOO_LARGE',
      'PASSWORD_REQUIRED',
      'WEB_CRYPTO_UNAVAILABLE',
      'WASM_FETCH_FAILED',
      'WASM_HASH_MISMATCH',
      'WASM_INIT_FAILED',
      'MOUNT_FAILED',
      'ARCHIVE_FAILED',
      'ARCHIVE_EMPTY',
      'SFX_FETCH_FAILED',
      'SFX_HASH_MISMATCH',
      'SFX_INVALID',
      'INTERNAL_ERROR',
    ]
    expect(Object.keys(messages.zh.errors.codes).sort()).toEqual(expected.sort())
    expect(Object.keys(messages.en.errors.codes).sort()).toEqual(expected.sort())
    expect(Object.keys(messages.zh.errors.selection).sort()).toEqual(
      ['INVALID_PATH', 'PATH_TOO_LONG', 'SOURCE_MISMATCH', 'TOO_MANY_FILES'].sort(),
    )
  })

  it('does not claim AEAD or absolute security', () => {
    expect(messages.zh.settings.cryptoNote).toContain('不是 AES-GCM')
    expect(messages.en.settings.cryptoNote).toContain('not AES-GCM')
    const text = JSON.stringify(messages.zh) + JSON.stringify(messages.en)
    expect(text).not.toMatch(/military-grade|军事级|绝对安全|bank-grade|bulletproof/)
  })
})
