import type {
  ArchiveErrorCode,
  ArchiveSettings,
  TaskResult,
  TaskStage,
} from './domain'

export interface WorkerFile {
  path: string
  file: File
}

export interface WorkerAssetUrls {
  wasmJsUrl: string
  wasmBinaryUrl: string
  sfxUrl: string
}

export interface WorkerStartRequest {
  type: 'start'
  files: WorkerFile[]
  settings: ArchiveSettings
  maxBytes: number
  assets: WorkerAssetUrls
}

export type WorkerResponse =
  | { type: 'stage'; stage: TaskStage }
  | { type: 'result'; result: TaskResult }
  | { type: 'error'; code: ArchiveErrorCode; message: string; detail?: string }

export interface TaskFailure {
  code: ArchiveErrorCode
  message: string
  detail?: string
}

export type TaskOutcome =
  | { status: 'done'; result: TaskResult }
  | { status: 'error'; error: TaskFailure }
  | { status: 'cancelled' }
