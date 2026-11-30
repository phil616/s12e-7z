import { describe, expect, it } from 'vitest'
import {
  buildSevenZipArgs,
  defaultBaseName,
  finalFileName,
  hasSevenZipMagic,
  sanitizeBaseName,
} from '../../src/lib/archive'

describe('buildSevenZipArgs', () => {
  it('uses LZMA2, level 5, header encryption and a single password argument', () => {
    const args = buildSevenZipArgs({
      level: 5,
      encrypt: true,
      encryptHeader: true,
      password: 'S3cret with spaces 中文',
    })
    expect(args).toEqual([
      'a',
      '-t7z',
      '-y',
      '-bsp0',
      '-m0=lzma2',
      '-mx=5',
      '-mhe=on',
      '-pS3cret with spaces 中文',
      '/work/out.7z',
      '.',
    ])
  })

  it('omits password and header encryption when encryption is disabled', () => {
    const args = buildSevenZipArgs({
      level: 5,
      encrypt: false,
      encryptHeader: true,
      password: 'ignored',
    })
    expect(args.some((arg) => arg.startsWith('-p'))).toBe(false)
    expect(args.some((arg) => arg.startsWith('-mhe='))).toBe(false)
    expect(args).toEqual(['a', '-t7z', '-y', '-bsp0', '-m0=lzma2', '-mx=5', '/work/out.7z', '.'])
  })

  it('uses Copy for level 0 and omits -mx', () => {
    const args = buildSevenZipArgs({
      level: 0,
      encrypt: true,
      encryptHeader: true,
      password: 'pw',
    })
    expect(args).toContain('-m0=copy')
    expect(args.some((arg) => arg.startsWith('-mx='))).toBe(false)
  })

  it('can disable header encryption explicitly', () => {
    const args = buildSevenZipArgs({
      level: 9,
      encrypt: true,
      encryptHeader: false,
      password: 'pw',
    })
    expect(args).toContain('-mhe=off')
    expect(args).toContain('-mx=9')
  })

  it('keeps the password as one argv element even when it starts with a dash', () => {
    const args = buildSevenZipArgs({
      level: 5,
      encrypt: true,
      encryptHeader: true,
      password: '-dash-pass',
    })
    expect(args.filter((arg) => arg === '-dash-pass' || arg === '-p-dash-pass')).toHaveLength(1)
    expect(args).toContain('-p-dash-pass')
  })
})

describe('sanitizeBaseName', () => {
  it('strips path and extension and blocks Windows-unsafe names', () => {
    expect(sanitizeBaseName('../../evil.7z')).toBe('.._.._evil')
    expect(sanitizeBaseName('report.7z')).toBe('report')
    expect(sanitizeBaseName('report.exe')).toBe('report')
    expect(sanitizeBaseName('CON')).toBe('_CON')
    expect(sanitizeBaseName('  name...  ')).toBe('name')
    expect(sanitizeBaseName('')).toBe('archive')
  })

  it('produces a date-stamped default name', () => {
    expect(defaultBaseName(new Date(2026, 10, 30))).toBe('web7z-20261130')
  })

  it('appends exactly one extension', () => {
    expect(finalFileName('foo', '7z')).toBe('foo.7z')
    expect(finalFileName('foo.exe', '7z')).toBe('foo.7z')
    expect(finalFileName('foo.7z', 'exe')).toBe('foo.exe')
  })
})

describe('hasSevenZipMagic', () => {
  it('detects the 7z signature at an offset', () => {
    const bytes = new Uint8Array(32)
    bytes.set([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c], 10)
    expect(hasSevenZipMagic(bytes)).toBe(false)
    expect(hasSevenZipMagic(bytes, 10)).toBe(true)
  })
})
