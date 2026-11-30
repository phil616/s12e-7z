import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { inspectSfx, readPeInfo } from '../../src/lib/sfx'

const sfx = fs.readFileSync(path.resolve('public/sfx/7z.sfx'))

describe('7z.sfx asset', () => {
  it('is a 32-bit Windows GUI PE (runs on x86 and x64 Windows via WoW64)', () => {
    const pe = readPeInfo(sfx)
    expect(pe.valid).toBe(true)
    expect(pe.machine).toBe(0x014c)
    expect(pe.bits).toBe(32)
    expect(pe.subsystem).toBe(2)
  })

  it('contains no archive until concatenated', () => {
    const layout = inspectSfx(sfx)
    expect(layout.archiveOffset).toBeNull()
  })

  it('is detected after concatenating a 7z signature', () => {
    const concatenated = Buffer.concat([sfx, Buffer.from([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])])
    const layout = inspectSfx(concatenated)
    expect(layout.archiveOffset).toBe(sfx.length)
    expect(layout.archiveMagicValid).toBe(true)
  })

  it('rejects non-PE data', () => {
    expect(readPeInfo(new Uint8Array(512)).valid).toBe(false)
    expect(readPeInfo(Buffer.from('MZ')).valid).toBe(false)
  })
})
