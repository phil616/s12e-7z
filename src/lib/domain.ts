/** Domain types shared by the UI, the worker and the tests. */

export type OutputFormat = '7z' | 'exe'

/** What the user selected as the archive source. */
export type SourceType = 'single' | 'multi' | 'folder'

export const SOURCE_TYPES: readonly SourceType[] = ['single', 'multi', 'folder']

export type CompressionLevel = 0 | 1 | 5 | 9

export const COMPRESSION_LEVELS: readonly CompressionLevel[] = [0, 1, 5, 9]

export interface SelectedFile {
  /** Sanitized path relative to the archive root, using forward slashes. */
  path: string
  /** Basename of the sanitized path. */
  name: string
  /** Original size in bytes (informational; the File is the source of truth). */
  size: number
  lastModified: number
  file: File
}

export interface ArchiveSettings {
  format: OutputFormat
  /** Filename without extension, already sanitized. */
  baseName: string
  level: CompressionLevel
  sourceType: SourceType
  /** When false the archive is created without a password (-p omitted). */
  encrypt: boolean
  encryptHeader: boolean
  password: string
}

export type TaskStage = 'initializing' | 'preparing' | 'compressing' | 'assembling'

export const TASK_STAGES: readonly TaskStage[] = [
  'initializing',
  'preparing',
  'compressing',
  'assembling',
]

export interface TaskResult {
  blob: Blob
  filename: string
  size: number
  /** SHA-256 of the encrypted .7z payload (not of the SFX stub). */
  archiveSha256: string
  format: OutputFormat
}

export type ArchiveErrorCode =
  | 'NO_FILES'
  | 'FILE_TOO_LARGE'
  | 'PASSWORD_REQUIRED'
  | 'WEB_CRYPTO_UNAVAILABLE'
  | 'WASM_FETCH_FAILED'
  | 'WASM_HASH_MISMATCH'
  | 'WASM_INIT_FAILED'
  | 'MOUNT_FAILED'
  | 'ARCHIVE_FAILED'
  | 'ARCHIVE_EMPTY'
  | 'SFX_FETCH_FAILED'
  | 'SFX_HASH_MISMATCH'
  | 'SFX_INVALID'
  | 'INTERNAL_ERROR'
