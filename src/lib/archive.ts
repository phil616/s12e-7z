import type { ArchiveSettings, CompressionLevel, OutputFormat } from './domain'

export const ARCHIVE_EXTENSIONS: Record<OutputFormat, string> = {
  '7z': '.7z',
  exe: '.exe',
}

export const SEVENZIP_MAGIC = new Uint8Array([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])

const INVALID_NAME_CHARS = /[<>:"/\\|?*\u0000-\u001f]/g
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i

export function sanitizeBaseName(raw: string): string {
  let name = raw
    .normalize('NFC')
    .replace(INVALID_NAME_CHARS, '_')
    .replace(/[. ]+$/g, '')
    .trim()
  name = name.replace(/\.(7z|exe)$/i, '')
  if (!name || name === '.' || name === '..') name = 'archive'
  if (WINDOWS_RESERVED.test(name)) name = `_${name}`
  return name.slice(0, 80)
}

export function defaultBaseName(now: Date = new Date()): string {
  const year = now.getFullYear()
  const month = (now.getMonth() + 1).toString().padStart(2, '0')
  const day = now.getDate().toString().padStart(2, '0')
  return `web7z-${year}${month}${day}`
}

export function finalFileName(baseName: string, format: OutputFormat): string {
  return `${sanitizeBaseName(baseName)}${ARCHIVE_EXTENSIONS[format]}`
}

/**
 * Build argv for 7-Zip. Arguments are always passed as an array; no shell is
 * involved. `-mhe=on` is 7-Zip's native header-encryption switch. When
 * encryption is disabled, no password or header-encryption switch is passed.
 */
export function buildSevenZipArgs(
  settings: Pick<ArchiveSettings, 'level' | 'encrypt' | 'encryptHeader' | 'password'>,
  outputPath = '/work/out.7z',
  sourcePath = '.',
): string[] {
  const level: CompressionLevel = settings.level
  const args = ['a', '-t7z', '-y', '-bsp0']
  if (level === 0) {
    args.push('-m0=copy')
  } else {
    args.push('-m0=lzma2', `-mx=${level}`)
  }
  if (settings.encrypt) {
    args.push(`-mhe=${settings.encryptHeader ? 'on' : 'off'}`)
    args.push(`-p${settings.password}`)
  }
  args.push(outputPath, sourcePath)
  return args
}

export function hasSevenZipMagic(bytes: Uint8Array, offset = 0): boolean {
  if (bytes.length - offset < SEVENZIP_MAGIC.length) return false
  return SEVENZIP_MAGIC.every((value, index) => bytes[offset + index] === value)
}
