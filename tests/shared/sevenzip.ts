import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { buildSevenZipArgs } from '../../src/lib/archive'
import type { CompressionLevel } from '../../src/lib/domain'

const require = createRequire(import.meta.url)
const SevenZip = require('7z-wasm') as (options: Record<string, unknown>) => Promise<SevenZipModule>
const pkgDir = path.dirname(require.resolve('7z-wasm/package.json'))

interface SevenZipModule {
  FS: {
    mkdir: (path: string) => void
    writeFile: (path: string, data: Uint8Array) => void
    readFile: (path: string) => Uint8Array
    readdir: (path: string) => string[]
    stat: (path: string) => { mode: number; size: number }
    isDir: (mode: number) => boolean
    chdir: (path: string) => void
  }
  callMain: (args: string[]) => number
}

export function sha256(data: Uint8Array): string {
  return createHash('sha256').update(data).digest('hex')
}

async function makeModule(logs: string[]): Promise<SevenZipModule> {
  return SevenZip({
    locateFile: (file: string) => path.join(pkgDir, file),
    print: (line: string) => logs.push(line),
    printErr: (line: string) => logs.push(line),
  })
}

function ensureDirectory(module: SevenZipModule, filePath: string): void {
  const parts = filePath.split('/').filter(Boolean)
  let current = ''
  for (let index = 0; index < parts.length - 1; index += 1) {
    current += `/${parts[index]}`
    try {
      module.FS.mkdir(current)
    } catch (error) {
      if ((error as { errno?: number }).errno !== 20) throw error
    }
  }
}

export interface InputFile {
  path: string
  data: Uint8Array
}

export interface CreateOptions {
  password: string
  level?: CompressionLevel
  encrypt?: boolean
  encryptHeader?: boolean
}

export interface CreatedArchive {
  bytes: Uint8Array
  log: string
}

export async function createArchiveWithWasm(
  files: InputFile[],
  options: CreateOptions,
): Promise<CreatedArchive> {
  const logs: string[] = []
  const module = await makeModule(logs)
  module.FS.mkdir('/work')
  module.FS.mkdir('/work/src')
  for (const file of files) {
    ensureDirectory(module, `/work/src/${file.path}`)
    module.FS.writeFile(`/work/src/${file.path}`, file.data)
  }
  module.FS.chdir('/work/src')
  const args = buildSevenZipArgs(
    {
      level: options.level ?? 5,
      encrypt: options.encrypt ?? true,
      encryptHeader: options.encryptHeader ?? true,
      password: options.password,
    },
    '/work/out.7z',
    '.',
  )
  let status: number | undefined
  try {
    status = module.callMain(args)
  } catch (error) {
    throw new Error(`7-Zip threw while creating: ${String(error)}\n${logs.join('')}`)
  }
  if (status !== 0) {
    throw new Error(`7-Zip exited with ${String(status)}\n${logs.join('')}`)
  }
  return { bytes: module.FS.readFile('/work/out.7z'), log: logs.join('') }
}

export interface ExtractionResult {
  ok: boolean
  files: Record<string, Buffer>
  error: string
}

export async function extractWithWasm(
  archive: Uint8Array,
  password: string,
  testMode = false,
): Promise<ExtractionResult> {
  const logs: string[] = []
  const module = await makeModule(logs)
  module.FS.mkdir('/work')
  module.FS.mkdir('/out')
  module.FS.writeFile('/work/archive.bin', archive)
  let status: number | undefined
  try {
    const passwordArgs = password.length > 0 ? [`-p${password}`] : []
    const args = testMode
      ? ['t', '/work/archive.bin', '-y', ...passwordArgs]
      : ['x', '/work/archive.bin', '-o/out', '-y', ...passwordArgs]
    status = module.callMain(args)
  } catch (error) {
    return { ok: false, files: {}, error: `7-Zip threw: ${String(error)}` }
  }
  if (status !== 0) {
    return { ok: false, files: {}, error: `7-Zip exited with ${String(status)}: ${logs.join('')}` }
  }
  const files: Record<string, Buffer> = {}
  if (!testMode) {
    walk(module, '/out', '', files)
  }
  return { ok: true, files, error: '' }
}

export interface ListingResult {
  ok: boolean
  text: string
  error: string
}

export async function listWithWasm(archive: Uint8Array, password: string): Promise<ListingResult> {
  const logs: string[] = []
  const module = await makeModule(logs)
  module.FS.mkdir('/work')
  module.FS.writeFile('/work/archive.bin', archive)
  let status: number | undefined
  try {
    const passwordArgs = password.length > 0 ? [`-p${password}`] : []
    status = module.callMain(['l', '-slt', `/work/archive.bin`, ...passwordArgs])
  } catch (error) {
    return { ok: false, text: logs.join(''), error: `7-Zip threw: ${String(error)}` }
  }
  return {
    ok: status === 0,
    text: logs.join(''),
    error: status === 0 ? '' : `7-Zip exited with ${String(status)}`,
  }
}

function walk(
  module: SevenZipModule,
  dir: string,
  prefix: string,
  out: Record<string, Buffer>,
): void {
  for (const name of module.FS.readdir(dir)) {
    if (name === '.' || name === '..') continue
    const full = `${dir}/${name}`
    const stat = module.FS.stat(full)
    if (module.FS.isDir(stat.mode)) {
      walk(module, full, `${prefix}${name}/`, out)
    } else {
      out[`${prefix}${name}`] = Buffer.from(module.FS.readFile(full))
    }
  }
}

export interface SfxRun {
  status: number | null
  signal: NodeJS.Signals | null
  stderr: string
  stdout: string
}

export function runSfx(exePath: string, password: string, outDir: string): SfxRun {
  const args = ['-y', `-o${outDir}`]
  if (password.length > 0) args.push(`-p${password}`)
  const result = spawnSync(exePath, args, {
    timeout: 120_000,
    encoding: 'utf8',
    windowsHide: true,
  })
  return {
    status: result.status,
    signal: result.signal,
    stderr: result.stderr ?? '',
    stdout: result.stdout ?? '',
  }
}

export function findNativeSevenZip(): string | null {
  const candidates: string[] = []
  if (process.env.WEB7Z_7ZA) candidates.push(process.env.WEB7Z_7ZA)
  if (process.platform === 'win32') {
    candidates.push(
      path.resolve('.research/7zip-extra/x64/7za.exe'),
      path.resolve('.tools/7za.exe'),
    )
  }
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) return candidate
  }
  for (const probeName of ['7za', '7zz']) {
    const probe = spawnSync(probeName, ['i'], { encoding: 'utf8', windowsHide: true })
    if (probe.status === 0) return probeName
  }
  return null
}
