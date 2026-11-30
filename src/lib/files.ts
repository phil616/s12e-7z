import type { SelectedFile, SourceType } from './domain'

export const MAX_FILES = 5000
export const MAX_PATH_CHARS = 240
export const MAX_SEGMENT_CHARS = 120

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i
const ILLEGAL_SEGMENT_CHARS = /[<>:"/\\|?*\u0000-\u001f]/g

export type FileSelectionErrorCode =
  | 'INVALID_PATH'
  | 'PATH_TOO_LONG'
  | 'TOO_MANY_FILES'
  | 'SOURCE_MISMATCH'

export class FileSelectionError extends Error {
  readonly code: FileSelectionErrorCode
  readonly path?: string

  constructor(code: FileSelectionErrorCode, message: string, path?: string) {
    super(message)
    this.name = 'FileSelectionError'
    this.code = code
    this.path = path
  }
}

function truncateSegment(segment: string): string {
  if (segment.length <= MAX_SEGMENT_CHARS) return segment
  const dot = segment.lastIndexOf('.')
  const extension = dot > 0 && segment.length - dot <= 20 ? segment.slice(dot) : ''
  const base = extension ? segment.slice(0, dot) : segment
  const maxBase = Math.max(1, MAX_SEGMENT_CHARS - extension.length)
  return `${base.slice(0, maxBase)}${extension}`
}

export function sanitizeSegment(raw: string): string {
  let segment = raw
    .normalize('NFC')
    .replace(ILLEGAL_SEGMENT_CHARS, '_')
    .replace(/[. ]+$/g, '')
    .trim()
  if (!segment || segment === '.' || segment === '..') segment = '_'
  if (WINDOWS_RESERVED.test(segment)) segment = `_${segment}`
  return truncateSegment(segment)
}

/**
 * Turns a browser-provided relative path into a safe archive path:
 * - no absolute roots, drive letters or `..` traversal
 * - forward slashes only
 * - Windows-safe segment names (the SFX target is Windows)
 */
export function sanitizeArchivePath(raw: string): string {
  if (typeof raw !== 'string') {
    throw new FileSelectionError('INVALID_PATH', 'Path is not a string')
  }
  let path = raw.replace(/\\/g, '/').normalize('NFC')
  path = path.replace(/^[a-zA-Z]:/, '').replace(/^\/+/, '')
  const segments = path.split('/')
  const sanitized: string[] = []
  for (const segment of segments) {
    if (segment === '' || segment === '.') continue
    if (segment === '..') {
      throw new FileSelectionError('INVALID_PATH', 'Path traversal is not allowed', raw)
    }
    sanitized.push(sanitizeSegment(segment))
  }
  if (sanitized.length === 0) {
    throw new FileSelectionError('INVALID_PATH', 'Empty path', raw)
  }
  const result = sanitized.join('/')
  if (result.length > MAX_PATH_CHARS) {
    throw new FileSelectionError('PATH_TOO_LONG', `Archive path exceeds ${MAX_PATH_CHARS} characters`, result)
  }
  return result
}

function splitName(path: string): { dir: string; base: string; extension: string } {
  const slash = path.lastIndexOf('/')
  const dir = slash >= 0 ? path.slice(0, slash + 1) : ''
  const name = slash >= 0 ? path.slice(slash + 1) : path
  const dot = name.lastIndexOf('.')
  if (dot <= 0 || name.length - dot > 20) {
    return { dir, base: name, extension: '' }
  }
  return { dir, base: name.slice(0, dot), extension: name.slice(dot) }
}

function uniquePath(candidate: string, usedLowercase: Set<string>): string {
  if (!usedLowercase.has(candidate.toLowerCase())) {
    usedLowercase.add(candidate.toLowerCase())
    return candidate
  }
  const { dir, base, extension } = splitName(candidate)
  for (let index = 2; index < 10000; index += 1) {
    const next = `${dir}${base} (${index})${extension}`
    if (!usedLowercase.has(next.toLowerCase())) {
      usedLowercase.add(next.toLowerCase())
      return next
    }
  }
  throw new FileSelectionError('INVALID_PATH', 'Unable to resolve duplicate file name', candidate)
}

export interface RawFileEntry {
  path: string
  file: File
}

export function entriesFromFileList(list: Iterable<File>): RawFileEntry[] {
  return Array.from(list).map((file) => {
    const relative = (file as File & { webkitRelativePath?: string }).webkitRelativePath
    return { path: relative && relative.length > 0 ? relative : file.name, file }
  })
}

/**
 * Sanitize and append entries, resolving case-insensitive path collisions with
 * a numeric suffix (Windows extraction is case-insensitive).
 */
export function appendSelectedFiles(
  existing: readonly SelectedFile[],
  incoming: readonly RawFileEntry[],
): SelectedFile[] {
  if (existing.length + incoming.length > MAX_FILES) {
    throw new FileSelectionError('TOO_MANY_FILES', `At most ${MAX_FILES} files are supported`)
  }
  const used = new Set(existing.map((entry) => entry.path.toLowerCase()))
  const result = [...existing]
  for (const entry of incoming) {
    const path = uniquePath(sanitizeArchivePath(entry.path), used)
    result.push({
      path,
      name: path.slice(path.lastIndexOf('/') + 1),
      size: entry.file.size,
      lastModified: entry.file.lastModified,
      file: entry.file,
    })
  }
  return result
}

export function totalSize(files: readonly SelectedFile[]): number {
  return files.reduce((sum, file) => sum + file.size, 0)
}

/**
 * Checks that the selected entries match the current task mode. Folder mode
 * requires relative paths with a directory segment; single/multi-file modes
 * require flat file names (no dropped folders).
 */
export function validateSourceEntries(
  entries: readonly RawFileEntry[],
  sourceType: SourceType,
): void {
  if (entries.length === 0) return
  const hasDirectorySegment = (path: string): boolean => /[\\/]/.test(path)
  if (sourceType === 'single') {
    if (entries.length !== 1 || hasDirectorySegment(entries[0].path)) {
      throw new FileSelectionError('SOURCE_MISMATCH', 'Single-file mode needs exactly one file')
    }
    return
  }
  if (sourceType === 'multi') {
    if (entries.some((entry) => hasDirectorySegment(entry.path))) {
      throw new FileSelectionError('SOURCE_MISMATCH', 'Multi-file mode does not accept folders')
    }
    return
  }
  if (!entries.every((entry) => hasDirectorySegment(entry.path))) {
    throw new FileSelectionError('SOURCE_MISMATCH', 'Directory mode needs a folder')
  }
}

export interface DropOptions {
  allowFiles?: boolean
  allowDirectories?: boolean
}

export async function readDroppedFiles(
  dataTransfer: DataTransfer,
  options: DropOptions = {},
): Promise<RawFileEntry[]> {
  const allowFiles = options.allowFiles ?? true
  const allowDirectories = options.allowDirectories ?? true
  const items = Array.from(dataTransfer.items ?? [])
  const entries: FileSystemEntry[] = []
  for (const item of items) {
    if (item.kind !== 'file') continue
    const entry = item.webkitGetAsEntry?.()
    if (entry) entries.push(entry)
  }
  if (entries.length === 0) {
    return entriesFromFileList(dataTransfer.files ?? [])
  }
  if (!allowDirectories && entries.some((entry) => entry.isDirectory)) {
    throw new FileSelectionError('SOURCE_MISMATCH', 'Folders are not allowed in this mode')
  }
  if (!allowFiles && entries.some((entry) => entry.isFile)) {
    throw new FileSelectionError('SOURCE_MISMATCH', 'Files are not allowed in directory mode')
  }
  const output: RawFileEntry[] = []
  for (const entry of entries) {
    await walkEntry(entry, output)
  }
  return output
}

async function walkEntry(entry: FileSystemEntry, output: RawFileEntry[]): Promise<void> {
  if (output.length >= MAX_FILES) {
    throw new FileSelectionError('TOO_MANY_FILES', `At most ${MAX_FILES} files are supported`)
  }
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) => {
      ;(entry as FileSystemFileEntry).file(resolve, reject)
    })
    output.push({ path: entry.fullPath || file.name, file })
    return
  }
  if (entry.isDirectory) {
    const reader = (entry as FileSystemDirectoryEntry).createReader()
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => {
        reader.readEntries(resolve, reject)
      })
      if (batch.length === 0) break
      for (const child of batch) {
        await walkEntry(child, output)
      }
    }
  }
}
