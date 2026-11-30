import type { SevenZipModuleFactory, SevenZipModule } from '7z-wasm'
import { ASSET_MANIFEST } from '../lib/assets'
import { buildSevenZipArgs, finalFileName, hasSevenZipMagic } from '../lib/archive'
import { Web7zError, toWeb7zError } from '../lib/errors'
import { sha256Hex } from '../lib/hash'
import { readPeInfo } from '../lib/sfx'
import type { TaskResult, TaskStage } from '../lib/domain'
import type { WorkerResponse, WorkerStartRequest } from '../lib/worker-protocol'

interface WorkerScope {
  postMessage: (message: WorkerResponse) => void
  onmessage: ((event: MessageEvent<WorkerStartRequest>) => void) | null
}

const scope = globalThis as unknown as WorkerScope

const MAX_LOG_BYTES = 16 * 1024
let logChunks: string[] = []
let logBytes = 0

function appendLog(chunk: string): void {
  if (logBytes >= MAX_LOG_BYTES) return
  const text = String(chunk)
  logChunks.push(text)
  logBytes += text.length
}

function resetLogs(): void {
  logChunks = []
  logBytes = 0
}

function sanitize(text: string, password: string): string {
  let output = text.replace(/\u0008/g, '').replace(/\u001b\[[0-9;]*m/g, '')
  if (password) output = output.split(password).join('***')
  output = output.replace(/(^|\s)-p\S+/g, '$1-p***')
  return output.trim().slice(-6000)
}

function stage(value: TaskStage): void {
  scope.postMessage({ type: 'stage', stage: value })
}

function blobPart(bytes: Uint8Array): BlobPart {
  return bytes as unknown as BlobPart
}

async function fetchVerified(
  url: string,
  expectedSha256: string,
  fetchCode: 'WASM_FETCH_FAILED' | 'SFX_FETCH_FAILED',
  hashCode: 'WASM_HASH_MISMATCH' | 'SFX_HASH_MISMATCH',
): Promise<Uint8Array> {
  let response: Response
  try {
    response = await fetch(url)
  } catch (error) {
    throw new Web7zError(fetchCode, `Unable to fetch ${url}`, String(error))
  }
  if (!response.ok) {
    throw new Web7zError(fetchCode, `Unable to fetch ${url}: HTTP ${response.status}`)
  }
  const buffer = await response.arrayBuffer()
  const actual = await sha256Hex(buffer)
  if (actual !== expectedSha256) {
    throw new Web7zError(
      hashCode,
      'Third-party asset integrity check failed',
      `expected SHA-256 ${expectedSha256}\nactual   SHA-256 ${actual}`,
    )
  }
  return new Uint8Array(buffer)
}

function validateSfx(bytes: Uint8Array): void {
  const sfx = ASSET_MANIFEST.sfx
  if (bytes.length !== sfx.size) {
    throw new Web7zError('SFX_INVALID', 'Unexpected SFX module size')
  }
  const pe = readPeInfo(bytes)
  if (!pe.valid || pe.subsystem !== 2 || (pe.machine !== 0x014c && pe.machine !== 0x8664)) {
    throw new Web7zError('SFX_INVALID', 'The SFX asset is not a Windows GUI executable')
  }
}

async function loadSevenZip(request: WorkerStartRequest): Promise<{
  module: SevenZipModule
  sfxBytes: Uint8Array | null
}> {
  const expected = ASSET_MANIFEST
  const [wasmBytes, sfxBytes] = await Promise.all([
    fetchVerified(
      request.assets.wasmBinaryUrl,
      expected.sevenZipWasm.wasm.sha256,
      'WASM_FETCH_FAILED',
      'WASM_HASH_MISMATCH',
    ),
    request.settings.format === 'exe'
      ? fetchVerified(
          request.assets.sfxUrl,
          expected.sfx.sha256,
          'SFX_FETCH_FAILED',
          'SFX_HASH_MISMATCH',
        )
      : Promise.resolve(null),
  ])

  if (sfxBytes) validateSfx(sfxBytes)

  let factory: SevenZipModuleFactory
  try {
    const loaded = (await import(/* @vite-ignore */ request.assets.wasmJsUrl)) as {
      default?: SevenZipModuleFactory
    }
    const candidate = loaded.default ?? (loaded as unknown as SevenZipModuleFactory)
    if (typeof candidate !== 'function') throw new Error('7z-wasm factory is not a function')
    factory = candidate
  } catch (error) {
    throw new Web7zError('WASM_INIT_FAILED', 'Unable to load the 7-Zip WASM module', String(error))
  }

  let module: SevenZipModule
  try {
    module = await factory({
      wasmBinary: wasmBytes.buffer as ArrayBuffer,
      locateFile: (file: string) => new URL(file, request.assets.wasmJsUrl).href,
      print: appendLog,
      printErr: appendLog,
    })
  } catch (error) {
    throw new Web7zError('WASM_INIT_FAILED', 'Unable to initialize 7-Zip WASM', String(error))
  }
  return { module, sfxBytes }
}

async function createArchive(request: WorkerStartRequest): Promise<TaskResult> {
  const { settings, files } = request
  if (settings.encrypt && !settings.password) {
    throw new Web7zError('PASSWORD_REQUIRED', 'Password is required')
  }
  if (files.length === 0) throw new Web7zError('NO_FILES', 'No files selected')
  const total = files.reduce((sum, file) => sum + file.file.size, 0)
  if (total > request.maxBytes) {
    throw new Web7zError('FILE_TOO_LARGE', 'Selected files exceed the configured size limit')
  }

  stage('initializing')
  const { module, sfxBytes } = await loadSevenZip(request)

  stage('preparing')
  try {
    module.FS.mkdir('/work')
    module.FS.mkdir('/work/src')
    module.FS.mount(
      module.WORKERFS,
      { blobs: files.map((entry) => ({ name: entry.path, data: entry.file })) },
      '/work/src',
    )
    module.FS.chdir('/work/src')
  } catch (error) {
    throw new Web7zError('MOUNT_FAILED', 'Unable to mount the selected files', String(error))
  }

  stage('compressing')
  let status: number | undefined
  try {
    status = module.callMain(buildSevenZipArgs(settings)) as unknown as number | undefined
  } catch (error) {
    throw new Web7zError('ARCHIVE_FAILED', '7-Zip failed while creating the archive', String(error))
  }
  if (status !== 0) {
    throw new Web7zError('ARCHIVE_FAILED', `7-Zip exited with status ${status ?? 'unknown'}`)
  }

  let archiveBytes: Uint8Array
  try {
    const stat = module.FS.stat('/work/out.7z')
    if (stat.size === 0) throw new Error('Archive is empty')
    archiveBytes = module.FS.readFile('/work/out.7z')
  } catch (error) {
    throw new Web7zError('ARCHIVE_EMPTY', '7-Zip did not produce an archive', String(error))
  }
  if (!hasSevenZipMagic(archiveBytes)) {
    throw new Web7zError('ARCHIVE_FAILED', 'Output does not have a 7z signature')
  }

  const archiveSha256 = await sha256Hex(archiveBytes)
  const filename = finalFileName(settings.baseName, settings.format)
  let blob: Blob

  if (settings.format === 'exe') {
    stage('assembling')
    if (!sfxBytes) throw new Web7zError('SFX_INVALID', 'SFX module was not loaded')
    blob = new Blob([blobPart(sfxBytes), blobPart(archiveBytes)], {
      type: 'application/octet-stream',
    })
  } else {
    blob = new Blob([blobPart(archiveBytes)], { type: 'application/x-7z-compressed' })
  }

  return {
    blob,
    filename,
    size: blob.size,
    archiveSha256,
    format: settings.format,
  }
}

scope.onmessage = async (event: MessageEvent<WorkerStartRequest>) => {
  const request = event.data
  if (!request || request.type !== 'start') return
  resetLogs()
  try {
    const result = await createArchive(request)
    scope.postMessage({ type: 'result', result })
  } catch (error) {
    const web7zError = toWeb7zError(error)
    const password = request.settings?.password ?? ''
    const detail = sanitize(
      [web7zError.detail, logChunks.join('')].filter(Boolean).join('\n'),
      password,
    )
    scope.postMessage({
      type: 'error',
      code: web7zError.code,
      message: sanitize(web7zError.message, password).slice(0, 400),
      detail: detail || undefined,
    })
  }
}
