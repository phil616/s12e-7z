import { describe, expect, it } from 'vitest'
import { resolveMaxTotalMb } from '../../src/lib/config'

describe('resolveMaxTotalMb', () => {
  it('defaults to 256 MiB', () => {
    expect(resolveMaxTotalMb(undefined, '')).toBe(256)
    expect(resolveMaxTotalMb('', '')).toBe(256)
  })

  it('honours the build-time environment value', () => {
    expect(resolveMaxTotalMb('128', '')).toBe(128)
    expect(resolveMaxTotalMb('1', '')).toBe(1)
  })

  it('lets a query override win and clamps to 1..1024', () => {
    expect(resolveMaxTotalMb('128', '?maxSizeMb=64')).toBe(64)
    expect(resolveMaxTotalMb('128', '?maxSizeMb=9999')).toBe(1024)
    expect(resolveMaxTotalMb('128', '?maxSizeMb=0')).toBe(128)
    expect(resolveMaxTotalMb('5000', '')).toBe(1024)
    expect(resolveMaxTotalMb('-3', '')).toBe(256)
  })

  it('ignores malformed overrides', () => {
    expect(resolveMaxTotalMb(undefined, '?maxSizeMb=abc')).toBe(256)
  })
})
