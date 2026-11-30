import { hasSevenZipMagic } from './archive'

export interface PeInfo {
  valid: boolean
  machine: number
  bits: 32 | 64 | null
  subsystem: number
}

/** Inspect a Windows PE header without executing the file. */
export function readPeInfo(bytes: Uint8Array): PeInfo {
  const invalid: PeInfo = { valid: false, machine: 0, bits: null, subsystem: 0 }
  if (bytes.length < 0x100) return invalid
  if (bytes[0] !== 0x4d || bytes[1] !== 0x5a) return invalid
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const peOffset = view.getUint32(0x3c, true)
  if (peOffset + 24 > bytes.length) return invalid
  if (
    bytes[peOffset] !== 0x50 ||
    bytes[peOffset + 1] !== 0x45 ||
    bytes[peOffset + 2] !== 0 ||
    bytes[peOffset + 3] !== 0
  ) {
    return invalid
  }
  const machine = view.getUint16(peOffset + 4, true)
  const optionalMagic = view.getUint16(peOffset + 24, true)
  const bits = optionalMagic === 0x10b ? 32 : optionalMagic === 0x20b ? 64 : null
  if (bits === null) return invalid
  const subsystem = view.getUint16(peOffset + 24 + 68, true)
  return { valid: true, machine, bits, subsystem }
}

export interface SfxLayout {
  pe: PeInfo
  archiveOffset: number | null
  archiveMagicValid: boolean
}

/** Inspect [PE SFX][7z archive] concatenation without executing it. */
export function inspectSfx(bytes: Uint8Array): SfxLayout {
  const pe = readPeInfo(bytes)
  let archiveOffset: number | null = null
  for (let offset = 0; offset + 6 <= bytes.length; offset += 1) {
    if (hasSevenZipMagic(bytes, offset)) {
      archiveOffset = offset
      break
    }
  }
  return {
    pe,
    archiveOffset,
    archiveMagicValid: archiveOffset !== null,
  }
}
