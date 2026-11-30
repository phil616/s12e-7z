<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  reactive,
  ref,
  shallowRef,
  watch,
  watchEffect,
} from 'vue'
import { ElMessage } from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import en from 'element-plus/es/locale/lang/en'
import { CircleCheck, Lock, MagicStick } from '@element-plus/icons-vue'
import FilePicker from './components/FilePicker.vue'
import SettingsForm from './components/SettingsForm.vue'
import TaskStatus from './components/TaskStatus.vue'
import type {
  CompressionLevel,
  OutputFormat,
  SelectedFile,
  SourceType,
  TaskResult,
  TaskStage,
} from './lib/domain'
import { defaultBaseName, finalFileName, sanitizeBaseName } from './lib/archive'
import { resolveMaxTotalMb } from './lib/config'
import { detectLocale, messages, rememberLocale, type Locale } from './lib/i18n'
import {
  FileSelectionError,
  appendSelectedFiles,
  totalSize,
  validateSourceEntries,
  type RawFileEntry,
} from './lib/files'
import { formatBytes } from './lib/format'
import { resolveAssetUrls } from './lib/assets'
import { startArchiveTask, type ArchiveTaskHandle } from './lib/worker-client'
import type { TaskFailure, WorkerStartRequest } from './lib/worker-protocol'
import type { UiPhase } from './lib/ui'
import { isRunningPhase } from './lib/ui'

const locale = ref<Locale>(detectLocale())
const t = computed(() => messages[locale.value])
const epLocale = computed(() => (locale.value === 'zh' ? zhCn : en))

const files = shallowRef<SelectedFile[]>([])
const settings = reactive({
  format: '7z' as OutputFormat,
  baseName: defaultBaseName(),
  level: 5 as CompressionLevel,
  sourceType: 'single' as SourceType,
  encrypt: true,
  encryptHeader: true,
  password: '',
  confirm: '',
})

const maxTotalBytes = resolveMaxTotalMb() * 1024 * 1024
const maxTotalLabel = formatBytes(maxTotalBytes)
const totalBytes = computed(() => totalSize(files.value))
const tooLarge = computed(() => totalBytes.value > maxTotalBytes)
const modeSummary = computed(() => t.value.modes.summary(settings.sourceType, settings.encrypt))

const phase = ref<UiPhase>('idle')
const stage = ref<TaskStage | null>(null)
const elapsed = ref(0)
const result = ref<TaskResult | null>(null)
const error = ref<TaskFailure | null>(null)
const downloadUrl = ref<string | null>(null)
const selectionError = ref<string | null>(null)
const securityOpen = ref(false)

let taskHandle: ArchiveTaskHandle | null = null
let timer: number | undefined
let startedAt = 0

const running = computed(() => isRunningPhase(phase.value))
const encryptionReady = computed(
  () => !settings.encrypt || (settings.password.length > 0 && settings.password === settings.confirm),
)
const canStart = computed(
  () => !running.value && files.value.length > 0 && !tooLarge.value && encryptionReady.value,
)
const startHint = computed(() => {
  if (running.value) return ''
  if (files.value.length === 0) return t.value.files.empty
  if (tooLarge.value) {
    return t.value.files.tooLarge(formatBytes(totalBytes.value), maxTotalLabel)
  }
  if (settings.encrypt && !settings.password) return t.value.settings.required
  if (settings.encrypt && settings.password !== settings.confirm) return t.value.settings.mismatch
  return ''
})

function revokeDownloadUrl(): void {
  if (downloadUrl.value) {
    URL.revokeObjectURL(downloadUrl.value)
    downloadUrl.value = null
  }
}

function clearResult(): void {
  if (running.value) return
  revokeDownloadUrl()
  result.value = null
  error.value = null
  stage.value = null
  phase.value = 'idle'
  elapsed.value = 0
}

function handleSelectionError(value: unknown): void {
  if (value instanceof FileSelectionError) {
    selectionError.value = t.value.errors.selection[value.code]
    if (value.code === 'SOURCE_MISMATCH') {
      ElMessage.warning(selectionError.value)
    }
  } else {
    selectionError.value = String(value)
  }
}

function addEntries(entries: RawFileEntry[]): void {
  try {
    if (settings.sourceType === 'single') {
      if (entries.length !== 1) {
        ElMessage.warning(t.value.files.singleOnly)
        return
      }
      validateSourceEntries(entries, 'single')
      files.value = appendSelectedFiles([], entries)
    } else {
      validateSourceEntries(entries, settings.sourceType)
      files.value = appendSelectedFiles(files.value, entries)
    }
    selectionError.value = null
    clearResult()
  } catch (value) {
    handleSelectionError(value)
  }
}

function removeFile(path: string): void {
  files.value = files.value.filter((entry) => entry.path !== path)
  clearResult()
}

function clearFiles(): void {
  files.value = []
  selectionError.value = null
  clearResult()
}

function startTimer(): void {
  stopTimer()
  startedAt = performance.now()
  elapsed.value = 0
  timer = window.setInterval(() => {
    elapsed.value = (performance.now() - startedAt) / 1000
  }, 250)
}

function stopTimer(): void {
  if (timer !== undefined) {
    window.clearInterval(timer)
    timer = undefined
  }
}

async function generate(): Promise<void> {
  if (!canStart.value) return
  clearResult()
  selectionError.value = null
  error.value = null
  stage.value = 'initializing'
  phase.value = 'initializing'
  startTimer()

  const request: WorkerStartRequest = {
    type: 'start',
    files: files.value.map((entry) => ({ path: entry.path, file: entry.file })),
    settings: {
      format: settings.format,
      baseName: sanitizeBaseName(settings.baseName),
      level: settings.level,
      sourceType: settings.sourceType,
      encrypt: settings.encrypt,
      encryptHeader: settings.encryptHeader,
      password: settings.password,
    },
    maxBytes: maxTotalBytes,
    assets: resolveAssetUrls(document.baseURI),
  }

  taskHandle = startArchiveTask(request, {
    onStage: (nextStage) => {
      stage.value = nextStage
      phase.value = nextStage
    },
  })
  const outcome = await taskHandle.promise
  taskHandle = null
  stopTimer()

  if (outcome.status === 'done') {
    result.value = outcome.result
    downloadUrl.value = URL.createObjectURL(outcome.result.blob)
    stage.value = null
    phase.value = 'done'
    return
  }
  if (outcome.status === 'error') {
    error.value = outcome.error
    stage.value = null
    phase.value = 'error'
    return
  }
  stage.value = null
  phase.value = 'cancelled'
}

function cancel(): void {
  if (!taskHandle) return
  taskHandle.cancel()
  taskHandle = null
  stopTimer()
  stage.value = null
  phase.value = 'cancelled'
}

function download(): void {
  if (!downloadUrl.value || !result.value) return
  const anchor = document.createElement('a')
  anchor.href = downloadUrl.value
  anchor.download = result.value.filename
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
}

function newTask(): void {
  clearResult()
  selectionError.value = null
  settings.password = ''
  settings.confirm = ''
}

function toggleLocale(): void {
  locale.value = locale.value === 'zh' ? 'en' : 'zh'
  rememberLocale(locale.value)
}

watch(
  () => settings.sourceType,
  () => {
    if (files.value.length > 0) files.value = []
    selectionError.value = null
    clearResult()
  },
)

watch(
  () => settings.encrypt,
  (encrypting) => {
    if (encrypting) {
      settings.encryptHeader = true
    } else {
      settings.password = ''
      settings.confirm = ''
      settings.encryptHeader = false
    }
    clearResult()
  },
)

watch(
  settings,
  () => {
    if (!running.value && phase.value !== 'idle') clearResult()
  },
  { deep: true },
)

watch(locale, () => {
  document.documentElement.lang = locale.value === 'zh' ? 'zh-CN' : 'en'
})

watchEffect(() => {
  document.title = `${t.value.app.title} — ${t.value.app.subtitle}`
})

onBeforeUnmount(() => {
  stopTimer()
  taskHandle?.cancel()
  taskHandle = null
  revokeDownloadUrl()
  settings.password = ''
  settings.confirm = ''
})
</script>

<template>
  <el-config-provider :locale="epLocale">
    <div class="app-shell">
      <header class="topbar">
        <div class="brand">
          <div class="brand-mark" aria-hidden="true">7z</div>
          <div class="brand-text">
            <h1>{{ t.app.title }}</h1>
            <p>{{ t.app.subtitle }}</p>
          </div>
        </div>
        <div class="topbar-actions">
          <el-tag type="success" effect="dark" round class="local-badge">
            <el-icon><CircleCheck /></el-icon>
            <span>{{ t.app.localBadge }}</span>
          </el-tag>
          <el-button :icon="Lock" @click="securityOpen = true">{{ t.security.button }}</el-button>
          <el-button text @click="toggleLocale">{{ t.app.language }}</el-button>
        </div>
      </header>

      <el-alert
        class="privacy-alert"
        type="success"
        :closable="false"
        show-icon
        :title="t.privacy.headline"
        :description="t.privacy.detail"
      />

      <main class="layout">
        <div class="stack area-files">
          <FilePicker
            :files="files"
            :max-bytes="maxTotalBytes"
            :disabled="running"
            :source-type="settings.sourceType"
            :t="t"
            @add="addEntries"
            @remove="removeFile"
            @clear="clearFiles"
            @error="handleSelectionError"
          />

          <el-card class="web-card info-card" shadow="never">
            <template #header>
              <div class="card-heading">
                <span>{{ t.info.title }}</span>
              </div>
            </template>
            <ul class="info-list">
              <li>{{ t.info.max(maxTotalLabel) }}</li>
              <li>{{ t.info.dirs }}</li>
              <li>{{ t.info.exe }}</li>
              <li>{{ t.info.crypto }}</li>
            </ul>
          </el-card>
        </div>

        <SettingsForm
          class="area-settings"
          v-model:source-type="settings.sourceType"
          v-model:format="settings.format"
          v-model:base-name="settings.baseName"
          v-model:level="settings.level"
          v-model:encrypt="settings.encrypt"
          v-model:encrypt-header="settings.encryptHeader"
          v-model:password="settings.password"
          v-model:confirm="settings.confirm"
          :disabled="running"
          :t="t"
        />

        <el-card class="web-card action-card area-action" shadow="never">
          <div class="action-summary">
            <div class="action-name">
              <span class="mono">{{ finalFileName(settings.baseName, settings.format) }}</span>
              <el-tag effect="plain" round>{{ modeSummary }}</el-tag>
              <el-tag :type="settings.encrypt ? 'success' : 'warning'" effect="plain" round>
                {{ settings.encrypt ? t.modes.encryptedTag : t.modes.unencryptedTag }}
              </el-tag>
              <span v-if="files.length" class="muted">
                {{ t.files.count(files.length) }} · {{ formatBytes(totalBytes) }}
              </span>
            </div>
            <p v-if="startHint" class="hint">{{ startHint }}</p>
            <el-alert
              v-if="selectionError"
              class="selection-alert"
              type="error"
              :closable="false"
              show-icon
              :title="selectionError"
            />
          </div>
          <el-button
            class="start-button"
            type="primary"
            size="large"
            :icon="MagicStick"
            :loading="running"
            :disabled="!canStart"
            @click="generate"
          >
            {{ running ? (stage ? t.task.stages[stage] : t.task.title) : t.actions.start }}
          </el-button>
        </el-card>

        <TaskStatus
          class="area-task"
          :t="t"
          :phase="phase"
          :stage="stage"
          :format="settings.format"
          :source-type="settings.sourceType"
          :encrypted="settings.encrypt"
          :elapsed-seconds="elapsed"
          :result="result"
          :error="error"
          :download-url="downloadUrl"
          @cancel="cancel"
          @download="download"
          @new-task="newTask"
        />
      </main>

      <footer class="footer">
        <span>{{ t.app.title }} {{ t.app.version }}</span>
        <span class="dot">·</span>
        <span>{{ t.footer.local }}</span>
        <span class="dot">·</span>
        <span>{{ t.footer.crypto }}</span>
        <span class="dot">·</span>
        <span>{{ t.footer.license }}</span>
      </footer>

      <el-dialog
        v-model="securityOpen"
        class="security-dialog"
        :title="t.security.title"
        width="min(680px, 92vw)"
      >
        <p class="security-intro">{{ t.security.intro }}</p>
        <div class="security-section">
          <h4>{{ t.security.localTitle }}</h4>
          <p>{{ t.security.localBody }}</p>
        </div>
        <div class="security-section">
          <h4>{{ t.security.cryptoTitle }}</h4>
          <p>{{ t.security.cryptoBody }}</p>
        </div>
        <div class="security-section">
          <h4>{{ t.security.limitsTitle }}</h4>
          <p>{{ t.security.limitsBody }}</p>
        </div>
        <div class="security-section">
          <h4>{{ t.security.exeTitle }}</h4>
          <p>{{ t.security.exeBody }}</p>
        </div>
        <template #footer>
          <el-button @click="securityOpen = false">{{ t.actions.close }}</el-button>
        </template>
      </el-dialog>
    </div>
  </el-config-provider>
</template>
