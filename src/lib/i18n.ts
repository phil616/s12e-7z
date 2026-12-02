import type { ArchiveErrorCode, CompressionLevel, SourceType, TaskStage } from './domain'
import type { FileSelectionErrorCode } from './files'

export type Locale = 'zh' | 'en'

const zh = {
  workspace: {
    title: '归档工作台',
    description: '从文件到归档，一站式完成压缩、加密与自解压打包。',
    selected: '已选文件',
    selectedDetail: '待处理的归档源文件',
    inputSize: '输入总大小',
    output: '输出格式',
    outputDetail: 'LZMA2 压缩引擎',
    selectStep: '选择源文件',
    configureStep: '配置归档',
    generateStep: '生成与下载',
    outputPreview: '输出预览',
    security: '加密设置',
    optional: '可选',
    fileQueue: '文件队列',
    queueHint: '添加文件后将在此显示，所有处理均在本地完成。',
    taskHint: '选择文件并完成配置后，点击「开始生成」。',
  },
  app: {
    title: 'Web7z',
    subtitle: '浏览器内 7-Zip 加密与 Windows 自解压归档',
    localBadge: '100% 本地处理',
    language: 'English',
    securityButton: '安全说明',
    version: 'v0.2.1',
  },
  privacy: {
    headline: '所有文件均在本地处理，不会上传。',
    detail: '文件、密码和归档只存在于当前浏览器内存中；没有后端、遥测、统计代码或第三方 CDN。',
  },
  info: {
    title: '使用说明与限制',
    max: (limit: string) => `单次任务最多 ${limit}，开始前先检查总大小。`,
    dirs: '空目录不会写入归档；文件名和路径会规范化为 Windows 安全形式。',
    exe: 'Windows EXE 由官方 7-Zip 26.06 SFX 模块拼接，未签名，可能触发 SmartScreen 提示。',
    crypto: '加密模式使用 7z AES-256-CBC；密码丢失后无法恢复。',
  },
  modes: {
    title: '任务模式',
    source: '来源类型',
    single: '单文件',
    multi: '多文件',
    folder: '目录',
    singleDesc: '压缩一个文件，保留文件名',
    multiDesc: '压缩多个文件，保留各自文件名',
    folderDesc: '压缩整个目录，保留相对路径',
    encrypt: '密码加密（可选）',
    encryptOn: '加密',
    encryptOff: '不加密',
    encryptionHint: '输入密码即启用 7z AES-256；留空密码则生成普通归档。',
    encryptedTag: '已加密',
    unencryptedTag: '未加密',
    summary: (source: SourceType, encrypted: boolean) =>
      `${source === 'single' ? '单文件' : source === 'multi' ? '多文件' : '目录'}${
        encrypted ? '加密压缩' : '压缩'
      }`,
  },
  files: {
    title: '文件与目录',
    dropSingle: '拖入一个文件，或点击“选择文件”',
    dropMulti: '拖入多个文件，或点击“选择文件”',
    dropFolder: '拖入一个文件夹，或点击“选择文件夹”',
    chooseFiles: '选择文件',
    chooseFolder: '选择文件夹',
    empty: '尚未选择文件',
    count: (n: number) => `${n} 个文件`,
    total: '总计',
    clear: '清空',
    remove: '移除',
    limit: (limit: string) => `单次任务上限 ${limit}`,
    tooLarge: (size: string, limit: string) => `所选文件共 ${size}，超过 ${limit} 上限。`,
    pathNotice: '归档内路径已规范化为 Windows 安全文件名；重复路径会自动加序号。',
    folderNote: '目录选择会保留相对路径。空目录不会被归档。',
    singleOnly: '单文件模式只能选择一个文件。',
  },
  settings: {
    title: '归档设置',
    format: '输出格式',
    format7z: '标准 7z',
    format7zDesc: '兼容 7-Zip、p7zip 与其他 7z 工具',
    formatExe: 'Windows EXE',
    formatExeDesc: '自解压，无需安装 7-Zip',
    name: '输出文件名',
    level: '压缩等级',
    levels: {
      0: '0 · 仅存储（Copy）',
      1: '1 · 快速',
      5: '5 · 标准（默认）',
      9: '9 · 最大',
    } as Record<CompressionLevel, string>,
    password: '密码（可选）',
    passwordPlaceholder: '留空则不加密，输入密码则启用 AES-256',
    confirm: '确认密码',
    confirmPlaceholder: '再次输入密码（可留空）',
    generate128: '随机 128 位',
    generate256: '随机 256 位',
    copy: '复制',
    copied: '密码已复制',
    copyFailed: '复制失败，请手动选择密码',
    mismatch: '两次输入的密码不一致',
    required: '请输入密码',
    passwordOptional:
      '密码是可选功能：不输入密码时只压缩、不加密；输入密码后才启用 7z 原生 AES-256。',
    headerEncryption: '加密文件名（-mhe=on）',
    headerEncryptionHint: '隐藏归档内的文件与目录名。关闭后，任何人在不知道密码时也能看到文件名。',
    cryptoNote:
      '使用 7z 原生 AES-256-CBC 加密与 7-Zip 内置密钥派生，不是 AES-GCM 等认证加密。安全性取决于密码强度。',
    unencryptedNote: '未输入密码：将生成不加密归档，任何拿到文件的人都能查看内容。',
    exeWarning:
      '生成的 EXE 没有 Authenticode 签名，可能触发 Windows SmartScreen 或杀毒软件提示。请勿关闭系统安全机制来绕过提示。',
  },
  actions: {
    start: '开始生成',
    cancel: '取消任务',
    download: '下载',
    newTask: '新建任务',
    retry: '重试',
    close: '关闭',
  },
  task: {
    title: '任务状态',
    idle: '等待开始',
    stages: {
      initializing: '初始化 7-Zip WASM',
      preparing: '准备文件',
      compressing: '压缩并加密',
      assembling: '拼接自解压模块',
    } as Record<TaskStage, string>,
    compressingPlain: '压缩',
    done: '完成',
    cancelled: '已取消',
    failed: '失败',
    indeterminate: '处理中 · 7-Zip WASM 同步执行，无法提供真实百分比',
    elapsed: (time: string) => `已用时 ${time}`,
    cancelHint: '取消会立即终止后台 Worker，并丢弃未完成的归档。',
  },
  result: {
    title: '生成完成',
    name: '文件名',
    size: '大小',
    hash: '7z 载荷 SHA-256',
    mode: '任务模式',
    encryption: '加密',
    encryptedValue: '已加密（AES-256）',
    unencryptedValue: '未加密',
    download: '下载文件',
    exeEncryptedNote: 'Windows：双击 EXE，输入密码，选择解压目录。',
    exePlainNote: 'Windows：双击 EXE 即可解压，无需密码。',
    note7z: '可用 7-Zip、p7zip 或其他兼容工具解压。',
  },
  errors: {
    title: '生成失败',
    code: '错误代码',
    detail: '技术详情',
    codes: {
      NO_FILES: '请选择至少一个文件。',
      FILE_TOO_LARGE: '所选文件超过大小上限。',
      PASSWORD_REQUIRED: '请输入密码。',
      WEB_CRYPTO_UNAVAILABLE: '当前环境不支持 Web Crypto，请通过 HTTPS 或 localhost 访问。',
      WASM_FETCH_FAILED: '无法加载 7-Zip WASM 资源。',
      WASM_HASH_MISMATCH: '7-Zip WASM 资源校验失败，可能已损坏或被篡改。',
      WASM_INIT_FAILED: '7-Zip WASM 初始化失败。',
      MOUNT_FAILED: '无法将所选文件挂载到虚拟文件系统。',
      ARCHIVE_FAILED: '7-Zip 创建归档失败。',
      ARCHIVE_EMPTY: '7-Zip 未生成有效归档。',
      SFX_FETCH_FAILED: '无法加载 Windows 自解压模块。',
      SFX_HASH_MISMATCH: '自解压模块校验失败，可能已损坏或被篡改。',
      SFX_INVALID: '自解压模块不是有效的 Windows GUI 可执行文件。',
      INTERNAL_ERROR: '发生内部错误。',
    } as Record<ArchiveErrorCode, string>,
    selection: {
      INVALID_PATH: '存在不安全的文件路径，已阻止归档。',
      PATH_TOO_LONG: '归档内路径过长（上限 240 个字符），请重命名文件。',
      TOO_MANY_FILES: '文件数量超过上限。',
      SOURCE_MISMATCH: '选择的来源与当前任务模式不匹配，请重新选择。',
    } as Record<FileSelectionErrorCode, string>,
  },
  security: {
    button: '安全说明',
    title: '安全说明',
    intro:
      'Web7z 直接调用 7-Zip WASM 与官方 SFX 模块，不自行实现密码学或归档格式。以下限制与边界请在使用前阅读。',
    localTitle: '完全本地处理',
    localBody:
      '文件、密码与归档只在当前浏览器内存中处理；没有后端、上传、遥测或第三方 CDN。关闭页面或终止任务后，Worker 与 WASM 实例会被释放。',
    cryptoTitle: '7z 原生加密',
    cryptoBody:
      '加密模式使用 AES-256-CBC 与 7-Zip 内置 KDF，不是 AEAD；7-Zip 编码器默认不生成 salt，密码强度决定实际安全性。密码丢失无法恢复。未加密模式不提供机密性。',
    limitsTitle: '引擎与输入限制',
    limitsBody:
      '7z-wasm 1.2.0 基于 7-Zip 24.09，仅用于创建归档；不要使用该构建解压不受信任的第三方归档。默认单次输入上限 256 MiB，并受浏览器内存与约 2 GiB WASM 堆限制。',
    exeTitle: 'Windows EXE',
    exeBody:
      '官方 7-Zip 26.06 SFX 为 32 位 x86 GUI 模块，在 64 位 Windows 上通过 WoW64 运行；EXE 未签名，可能触发 SmartScreen 或杀毒提示。不要通过关闭系统安全机制来绕过。',
    close: '关闭',
  },
  footer: {
    local: '无上传 · 无遥测 · 无第三方 CDN',
    crypto: '7z AES-256-CBC · 非 AEAD',
    license: '前端代码 MIT；包含 LGPL 许可的 7-Zip 组件',
  },
}

export type Messages = typeof zh

const en: Messages = {
  workspace: {
    title: 'Archive workspace',
    description: 'Compress, encrypt and package your files in one local workspace.',
    selected: 'Selected files',
    selectedDetail: 'Source files ready to archive',
    inputSize: 'Total input size',
    output: 'Output format',
    outputDetail: 'LZMA2 compression engine',
    selectStep: 'Select files',
    configureStep: 'Configure archive',
    generateStep: 'Create & download',
    outputPreview: 'Output preview',
    security: 'Encryption settings',
    optional: 'Optional',
    fileQueue: 'File queue',
    queueHint: 'Added files appear here. All processing stays on your device.',
    taskHint: 'Select files, configure your archive, then click Create archive.',
  },
  app: {
    title: 'Web7z',
    subtitle: '7-Zip encryption and Windows self-extracting archives in your browser',
    localBadge: '100% local',
    language: '中文',
    securityButton: 'Security',
    version: 'v0.2.1',
  },
  privacy: {
    headline: 'All files are processed locally. Nothing is uploaded.',
    detail:
      'Files, passwords and archives stay in this browser tab. There is no backend, telemetry, analytics or third-party CDN.',
  },
  info: {
    title: 'Notes and limits',
    max: (limit: string) => `Up to ${limit} per task; the total size is checked before processing.`,
    dirs: 'Empty folders are not archived; names and paths are normalized to Windows-safe forms.',
    exe: 'The EXE uses the official 7-Zip 26.06 SFX module and is unsigned, so SmartScreen may warn.',
    crypto: 'Encrypted mode uses 7z AES-256-CBC; a lost password cannot be recovered.',
  },
  modes: {
    title: 'Task mode',
    source: 'Source type',
    single: 'Single file',
    multi: 'Multiple files',
    folder: 'Folder',
    singleDesc: 'Compress one file, keep its name',
    multiDesc: 'Compress several files, keep their names',
    folderDesc: 'Compress a folder tree, keep relative paths',
    encrypt: 'Password encryption (optional)',
    encryptOn: 'Encrypted',
    encryptOff: 'Not encrypted',
    encryptionHint: 'Enter a password to enable 7z AES-256; leave it empty for a plain archive.',
    encryptedTag: 'Encrypted',
    unencryptedTag: 'Not encrypted',
    summary: (source: SourceType, encrypted: boolean) =>
      `${source === 'single' ? 'Single file' : source === 'multi' ? 'Multiple files' : 'Folder'} ${
        encrypted ? 'encrypted' : 'plain'
      }`,
  },
  files: {
    title: 'Files and folders',
    dropSingle: 'Drop one file here, or choose a file',
    dropMulti: 'Drop several files here, or choose files',
    dropFolder: 'Drop a folder here, or choose a folder',
    chooseFiles: 'Choose files',
    chooseFolder: 'Choose folder',
    empty: 'No files selected yet',
    count: (n: number) => `${n} file${n === 1 ? '' : 's'}`,
    total: 'Total',
    clear: 'Clear',
    remove: 'Remove',
    limit: (limit: string) => `Limit per task: ${limit}`,
    tooLarge: (size: string, limit: string) => `Selected ${size}, above the ${limit} limit.`,
    pathNotice:
      'Archive paths are normalized to Windows-safe names; duplicates get a numeric suffix.',
    folderNote: 'Folder mode keeps relative paths. Empty folders are not archived.',
    singleOnly: 'Single-file mode accepts exactly one file.',
  },
  settings: {
    title: 'Archive settings',
    format: 'Output format',
    format7z: 'Standard 7z',
    format7zDesc: 'Works with 7-Zip, p7zip and other 7z tools',
    formatExe: 'Windows EXE',
    formatExeDesc: 'Self-extracting, no 7-Zip installation needed',
    name: 'Output file name',
    level: 'Compression level',
    levels: {
      0: '0 · Store (Copy)',
      1: '1 · Fast',
      5: '5 · Normal (default)',
      9: '9 · Maximum',
    } as Record<CompressionLevel, string>,
    password: 'Password (optional)',
    passwordPlaceholder: 'Leave empty for no encryption, or enter a password for AES-256',
    confirm: 'Confirm password',
    confirmPlaceholder: 'Enter the password again (optional)',
    generate128: 'Random 128-bit',
    generate256: 'Random 256-bit',
    copy: 'Copy',
    copied: 'Password copied',
    copyFailed: 'Copy failed; select the password manually',
    mismatch: 'Passwords do not match',
    required: 'Enter a password',
    passwordOptional:
      'The password is optional: leave it empty to compress without encryption; enter one to enable native 7z AES-256.',
    headerEncryption: 'Encrypt file names (-mhe=on)',
    headerEncryptionHint:
      'Hides file and folder names in the archive. When off, names are visible without the password.',
    cryptoNote:
      'Uses native 7z AES-256-CBC encryption and the 7-Zip key derivation function, not AES-GCM or another AEAD scheme. Security depends on password strength.',
    unencryptedNote:
      'No password entered: the archive will not be encrypted, and anyone with the file can read its contents.',
    exeWarning:
      'The generated EXE is not Authenticode-signed and may trigger Windows SmartScreen or antivirus warnings. Do not disable system protections to bypass warnings.',
  },
  actions: {
    start: 'Create archive',
    cancel: 'Cancel task',
    download: 'Download',
    newTask: 'New task',
    retry: 'Retry',
    close: 'Close',
  },
  task: {
    title: 'Task status',
    idle: 'Waiting to start',
    stages: {
      initializing: 'Initializing 7-Zip WASM',
      preparing: 'Preparing files',
      compressing: 'Compressing and encrypting',
      assembling: 'Assembling the SFX module',
    } as Record<TaskStage, string>,
    compressingPlain: 'Compressing',
    done: 'Done',
    cancelled: 'Cancelled',
    failed: 'Failed',
    indeterminate: 'Working · 7-Zip WASM runs synchronously, so no honest percentage is available',
    elapsed: (time: string) => `Elapsed ${time}`,
    cancelHint: 'Cancel terminates the background worker and discards the unfinished archive.',
  },
  result: {
    title: 'Archive ready',
    name: 'File name',
    size: 'Size',
    hash: '7z payload SHA-256',
    mode: 'Task mode',
    encryption: 'Encryption',
    encryptedValue: 'Encrypted (AES-256)',
    unencryptedValue: 'Not encrypted',
    download: 'Download file',
    exeEncryptedNote:
      'Windows: double-click the EXE, enter the password and choose an extraction folder.',
    exePlainNote: 'Windows: double-click the EXE to extract; no password is needed.',
    note7z: 'Extract with 7-Zip, p7zip or any compatible tool.',
  },
  errors: {
    title: 'Archive creation failed',
    code: 'Error code',
    detail: 'Technical details',
    codes: {
      NO_FILES: 'Select at least one file.',
      FILE_TOO_LARGE: 'The selected files exceed the size limit.',
      PASSWORD_REQUIRED: 'Enter a password.',
      WEB_CRYPTO_UNAVAILABLE: 'Web Crypto is unavailable; use HTTPS or localhost.',
      WASM_FETCH_FAILED: 'Unable to load the 7-Zip WASM asset.',
      WASM_HASH_MISMATCH: 'The 7-Zip WASM asset failed integrity verification.',
      WASM_INIT_FAILED: 'Unable to initialize 7-Zip WASM.',
      MOUNT_FAILED: 'Unable to mount the selected files into the virtual file system.',
      ARCHIVE_FAILED: '7-Zip failed to create the archive.',
      ARCHIVE_EMPTY: '7-Zip did not produce a valid archive.',
      SFX_FETCH_FAILED: 'Unable to load the Windows self-extracting module.',
      SFX_HASH_MISMATCH: 'The SFX module failed integrity verification.',
      SFX_INVALID: 'The SFX module is not a valid Windows GUI executable.',
      INTERNAL_ERROR: 'An internal error occurred.',
    } as Record<ArchiveErrorCode, string>,
    selection: {
      INVALID_PATH: 'An unsafe file path was blocked.',
      PATH_TOO_LONG: 'An archive path is too long (240 character limit). Rename the file.',
      TOO_MANY_FILES: 'Too many files.',
      SOURCE_MISMATCH: 'The selected source does not match the current task mode.',
    } as Record<FileSelectionErrorCode, string>,
  },
  security: {
    button: 'Security',
    title: 'Security notes',
    intro:
      'Web7z calls 7-Zip WASM and the official SFX module directly. It does not implement cryptography or archive formats itself. Read these limits before use.',
    localTitle: 'Fully local processing',
    localBody:
      'Files, passwords and archives stay in this browser tab. There is no backend, upload, telemetry or third-party CDN. The worker and WASM instance are released when a task ends or the tab closes.',
    cryptoTitle: 'Native 7z encryption',
    cryptoBody:
      'Encrypted mode uses AES-256-CBC and the 7-Zip KDF, not AEAD. The 7-Zip encoder generates no salt by default, so password strength drives security. A lost password cannot be recovered. Plain mode provides no confidentiality.',
    limitsTitle: 'Engine and input limits',
    limitsBody:
      '7z-wasm 1.2.0 is based on 7-Zip 24.09 and is used for archive creation only. Do not use this build to extract untrusted third-party archives. The default input limit is 256 MiB, bounded by browser memory and the ~2 GiB WASM heap.',
    exeTitle: 'Windows EXE',
    exeBody:
      'The official 7-Zip 26.06 SFX is a 32-bit x86 GUI module running under WoW64 on 64-bit Windows. The EXE is unsigned and may trigger SmartScreen or antivirus warnings. Do not disable system protections to bypass them.',
    close: 'Close',
  },
  footer: {
    local: 'No uploads · no telemetry · no third-party CDN',
    crypto: '7z AES-256-CBC · not AEAD',
    license: 'Frontend MIT; includes LGPL-licensed 7-Zip components',
  },
}

export const messages: Record<Locale, Messages> = { zh, en }

const LOCALE_KEY = 'web7z.locale'

export function detectLocale(): Locale {
  try {
    const saved = localStorage.getItem(LOCALE_KEY)
    if (saved === 'zh' || saved === 'en') return saved
  } catch {
    // Storage can be disabled; locale detection is non-critical.
  }
  const languages =
    typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language])
  return languages.some((language) => language.toLowerCase().startsWith('zh')) ? 'zh' : 'en'
}

export function rememberLocale(locale: Locale): void {
  try {
    localStorage.setItem(LOCALE_KEY, locale)
  } catch {
    // Ignore storage failures.
  }
}
