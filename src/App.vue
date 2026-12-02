<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, shallowRef, watch, watchEffect } from 'vue'
import { ElMessage } from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import en from 'element-plus/es/locale/lang/en'
import {
  Box,
  CircleCheck,
  Document,
  FolderOpened,
  Lock,
  MagicStick,
  Right,
} from '@element-plus/icons-vue'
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
  encryptHeader: true,
  password: '',
  confirm: '',
})

const maxTotalBytes = resolveMaxTotalMb() * 1024 * 1024
const maxTotalLabel = formatBytes(maxTotalBytes)
const totalBytes = computed(() => totalSize(files.value))
const tooLarge = computed(() => totalBytes.value > maxTotalBytes)
const encrypted = computed(() => settings.password.length > 0)
const modeSummary = computed(() => t.value.modes.summary(settings.sourceType, encrypted.value))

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
const passwordReady = computed(() => {
  if (settings.password.length === 0) return settings.confirm.length === 0
  return settings.password === settings.confirm
})
const canStart = computed(
  () => !running.value && files.value.length > 0 && !tooLarge.value && passwordReady.value,
)
const startHint = computed(() => {
  if (running.value) return ''
  if (files.value.length === 0) return t.value.files.empty
  if (tooLarge.value) {
    return t.value.files.tooLarge(formatBytes(totalBytes.value), maxTotalLabel)
  }
  if (!passwordReady.value) return t.value.settings.mismatch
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
      encrypt: encrypted.value,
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
      <a class="skip-link" href="#workspace">{{ t.workspace.title }}</a>
      <header class="topbar">
        <div class="brand">
          <div class="brand-mark" aria-hidden="true">
            <el-icon><Box /></el-icon>
          </div>
          <div class="brand-text">
            <h1>{{ t.app.title }}</h1>
            <span class="brand-caption">ARCHIVE CONSOLE</span>
          </div>
          <span class="version-badge">{{ t.app.version }}</span>
        </div>
        <div class="topbar-actions">
          <span class="local-badge"><span class="status-dot"></span>{{ t.app.localBadge }}</span>
          <span class="toolbar-divider" aria-hidden="true"></span>
          <el-button text :icon="Lock" @click="securityOpen = true">{{
            t.security.button
          }}</el-button>
          <el-button class="language-button" @click="toggleLocale">{{ t.app.language }}</el-button>
        </div>
      </header>

      <main id="workspace" class="workspace-content" tabindex="-1">
        <section class="workspace-heading">
          <div>
            <p class="eyebrow">FILE ARCHIVING / WORKSPACE</p>
            <h2>{{ t.workspace.title }}<span class="heading-dot">.</span></h2>
            <p class="workspace-description">{{ t.workspace.description }}</p>
          </div>
          <div class="workspace-emblem" aria-hidden="true">
            <el-icon><Box /></el-icon><span>7z</span>
          </div>
        </section>

        <section class="overview-grid" :aria-label="t.workspace.title">
          <div class="overview-card">
            <div class="overview-icon">
              <el-icon><Document /></el-icon>
            </div>
            <div>
              <span class="overview-label">{{ t.workspace.selected }}</span
              ><strong class="overview-value"
                >{{ files.length.toString().padStart(2, '0')
                }}<span>{{ t.workspace.selectedDetail }}</span></strong
              >
            </div>
          </div>
          <div class="overview-card">
            <div class="overview-icon blue">
              <el-icon><FolderOpened /></el-icon>
            </div>
            <div>
              <span class="overview-label">{{ t.workspace.inputSize }}</span
              ><strong class="overview-value"
                >{{ formatBytes(totalBytes) }}<span>/ {{ maxTotalLabel }}</span></strong
              >
            </div>
          </div>
          <div class="overview-card">
            <div class="overview-icon violet">
              <el-icon><Box /></el-icon>
            </div>
            <div>
              <span class="overview-label">{{ t.workspace.output }}</span
              ><strong class="overview-value format-value"
                >{{ settings.format === '7z' ? '.7z' : '.exe'
                }}<span>{{ t.workspace.outputDetail }}</span></strong
              >
            </div>
            <span class="format-chip">{{ settings.format === '7z' ? '7-ZIP' : 'SFX' }}</span>
          </div>
        </section>

        <el-alert
          class="privacy-alert"
          type="success"
          :closable="false"
          show-icon
          :title="t.privacy.headline"
          :description="t.privacy.detail"
        />

        <ol class="workflow" :aria-label="t.modes.title">
          <li :class="{ 'is-complete': files.length > 0 }">
            <span class="workflow-number"
              ><el-icon v-if="files.length"><CircleCheck /></el-icon
              ><template v-else>01</template></span
            ><span>{{ t.workspace.selectStep }}</span>
          </li>
          <li :class="{ 'is-current': files.length > 0 }">
            <span class="workflow-number">02</span><span>{{ t.workspace.configureStep }}</span>
          </li>
          <li
            :class="{
              'is-current': running,
              'is-complete': phase === 'done',
            }"
          >
            <span class="workflow-number"
              ><el-icon v-if="phase === 'done'"><CircleCheck /></el-icon
              ><template v-else>03</template></span
            ><span>{{ t.workspace.generateStep }}</span>
          </li>
        </ol>

        <div class="layout">
          <div class="stack area-files">
            <FilePicker
              id="files-panel"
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

            <TaskStatus
              id="task-panel"
              :t="t"
              :phase="phase"
              :stage="stage"
              :format="settings.format"
              :source-type="settings.sourceType"
              :encrypted="encrypted"
              :elapsed-seconds="elapsed"
              :result="result"
              :error="error"
              :download-url="downloadUrl"
              @cancel="cancel"
              @download="download"
              @new-task="newTask"
            />
          </div>

          <SettingsForm
            id="settings-panel"
            class="area-settings"
            v-model:source-type="settings.sourceType"
            v-model:format="settings.format"
            v-model:base-name="settings.baseName"
            v-model:level="settings.level"
            v-model:encrypt-header="settings.encryptHeader"
            v-model:password="settings.password"
            v-model:confirm="settings.confirm"
            :disabled="running"
            :t="t"
          />

          <el-card class="web-card action-card area-action" shadow="never">
            <div class="action-summary">
              <span class="output-label">{{ t.workspace.outputPreview }}</span>
              <div class="action-name">
                <el-icon class="output-icon"><Box /></el-icon>
                <span class="mono">{{ finalFileName(settings.baseName, settings.format) }}</span>
                <el-tag effect="plain" round>{{ modeSummary }}</el-tag>
                <el-tag :type="encrypted ? 'success' : 'warning'" effect="plain" round>
                  {{ encrypted ? t.modes.encryptedTag : t.modes.unencryptedTag }}
                </el-tag>
                <span v-if="files.length" class="muted">
                  {{ t.files.count(files.length) }} ·
                  {{ formatBytes(totalBytes) }}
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
              <el-icon v-if="!running" class="start-arrow"><Right /></el-icon>
            </el-button>
          </el-card>
        </div>

        <details class="guidelines">
          <summary>
            <span class="heading-label"
              ><el-icon><CircleCheck /></el-icon>{{ t.info.title }}</span
            >
            <el-icon class="guidelines-arrow"><Right /></el-icon>
          </summary>
          <ul class="info-list">
            <li>{{ t.info.max(maxTotalLabel) }}</li>
            <li>{{ t.info.dirs }}</li>
            <li>{{ t.info.exe }}</li>
            <li>{{ t.info.crypto }}</li>
          </ul>
        </details>

        <footer class="footer">
          <span>{{ t.app.title }} {{ t.app.version }}</span>
          <span class="dot">·</span>
          <span>{{ t.footer.local }}</span>
          <span class="dot">·</span>
          <span>{{ t.footer.crypto }}</span>
          <span class="dot">·</span>
          <span>{{ t.footer.license }}</span>
        </footer>
      </main>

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
