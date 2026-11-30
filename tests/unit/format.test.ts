import { describe, expect, it } from 'vitest'
import { formatBytes, formatDuration } from '../../src/lib/format'

describe('formatBytes', () => {
  it('formats bytes, KiB and MiB', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1024)).toBe('1.00 KiB')
    expect(formatBytes(1536)).toBe('1.50 KiB')
    expect(formatBytes(256 * 1024 * 1024)).toBe('256 MiB')
  })

  it('handles invalid values', () => {
    expect(formatBytes(-1)).toBe('—')
    expect(formatBytes(Number.NaN)).toBe('—')
  })
})

describe('formatDuration', () => {
  it('formats seconds and minutes', () => {
    expect(formatDuration(0)).toBe('0s')
    expect(formatDuration(59.9)).toBe('59s')
    expect(formatDuration(61)).toBe('1m 01s')
    expect(formatDuration(3600)).toBe('60m 00s')
  })
})
