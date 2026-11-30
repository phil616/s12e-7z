import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { generateRandomPassword, bytesToBase64Url } from '../../src/lib/password'

describe('password generation', () => {
  it('produces 22 Base64URL chars for 128 bits and 43 for 256 bits', () => {
    const p128 = generateRandomPassword(128)
    const p256 = generateRandomPassword(256)
    expect(p128).toHaveLength(22)
    expect(p256).toHaveLength(43)
    expect(p128).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(p256).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(p128).not.toBe(generateRandomPassword(128))
  })

  it('encodes bytes without padding', () => {
    expect(bytesToBase64Url(new Uint8Array([0, 0, 0]))).toBe('AAAA')
    expect(bytesToBase64Url(new Uint8Array([0xff, 0xff, 0xff]))).toBe('____')
    expect(bytesToBase64Url(new Uint8Array([0x66]))).toBe('Zg')
  })

  it('rejects unsupported entropy sizes', () => {
    expect(() => generateRandomPassword(64 as never)).toThrow()
  })

  it('never uses Math.random in the password module', () => {
    const source = fs.readFileSync(path.resolve('src/lib/password.ts'), 'utf8')
    expect(source).not.toContain('Math.random')
    expect(source).toContain('crypto.getRandomValues')
  })
})
