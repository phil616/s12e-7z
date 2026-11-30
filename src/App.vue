<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, shallowRef, watch, watchEffect } from 'vue'
import FilePicker from './components/FilePicker.vue'
import SettingsForm from './components/SettingsForm.vue'
import TaskStatus from './components/TaskStatus.vue'
import type {
  CompressionLevel,
  OutputFormat,
  SelectedFile,
  TaskResult,
  TaskStage,
} from './lib/domain'
import {
  defaultBaseName,
  finalFileName,
  sanitizeBaseName,
} from './lib/archive'
import { resolveMaxTotalMb } from './lib/config'
import { detectLocale, messages, rememberLocale, type Locale } from './lib/i18n'
import {
  FileSelectionError,
  appendSelectedFiles,
  totalSize,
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

const files = shallowRef<SelectedFile[]>([])
const settings = reactive({
  format: '7z' as OutputFormat,
  baseName: defaultBaseName(),
  level: 5 as CompressionLevel,
  encryptHeader: true,
  password: '',
  confirm: '',
})

const maxTotalBytes = resolveMaxTotalMb() * 1024 * 1024
const maxTotalLabel = formatBytes(maxTotalBytes)
const totalBytes = computed(() => totalSize(files.value))
const tooLarge = computed(() => totalBytes.value > maxTotalBytes)

const phase = ref<UiPhase>('idle')
const stage = ref<TaskStage | null>(null)
const elapsed = ref(0)
const result = ref<TaskResult | null>(null)
const error = ref<TaskFailure | null>(null)
const downloadUrl = ref<string | null>(null)
const selectionError = ref<string | null>(null)

let taskHandle: ArchiveTaskHandle | null = null
let timer: number | undefined
let startedAt = 0

const running = computed(() => isRunningPhase(phase.value))
const canStart = computed(
  () =>
    !running.value &&
    files.value.length > 0 &&
    !tooLarge.value &&
    settings.password.length > 0 &&
    settings.password === settings.confirm,
)
const startHint = computed(() => {
  if (running.value) return ''
  if (files.value.length === 0) return t.value.files.empty
  if (tooLarge.value) return t.value.files.tooLarge(formatBytes(totalBytes.value), maxTotalLabel)
  if (!settings.password) return t.value.settings.required
  if (settings.password !== settings.confirm) return t.value.settings.mismatch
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
  } else {
    selectionError.value = String(value)
  }
}

function addEntries(entries: RawFileEntry[]): void {
  try {
    files.value = appendSelectedFiles(files.value, entries)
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
        <span class="local-badge">
          <span class="local-dot" aria-hidden="true"></span>
          {{ t.app.localBadge }}
        </span>
        <button type="button" class="button ghost small" @click="toggleLocale">
          {{ t.app.language }}
        </button>
      </div>
    </header>

    <div class="privacy-banner" role="note">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
        <path d="M12 3 5 6v5.5c0 4.2 2.9 8 7 9.5 4.1-1.5 7-5.3 7-9.5V6l-7-3Z" />
        <path d="m9 12 2 2 4-4" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <div>
        <strong>{{ t.privacy.headline }}</strong>
        <span>{{ t.privacy.detail }}</span>
      </div>
    </div>

    <main class="layout">
      <div class="stack area-files">
        <FilePicker
          :files="files"
          :max-bytes="maxTotalBytes"
          :disabled="running"
          :t="t"
          @add="addEntries"
          @remove="removeFile"
          @clear="clearFiles"
          @error="handleSelectionError"
        />
        <section class="card info-card" aria-labelledby="info-title">
          <h2 id="info-title">{{ t.info.title }}</h2>
          <ul class="info-list">
            <li>{{ t.info.max(maxTotalLabel) }}</li>
            <li>{{ t.info.dirs }}</li>
            <li>{{ t.info.exe }}</li>
            <li>{{ t.info.crypto }}</li>
          </ul>
        </section>
      </div>

      <SettingsForm
        class="area-settings"
        v-model:format="settings.format"
        v-model:base-name="settings.baseName"
        v-model:level="settings.level"
        v-model:encrypt-header="settings.encryptHeader"
        v-model:password="settings.password"
        v-model:confirm="settings.confirm"
        :disabled="running"
        :t="t"
      />

      <section class="card action-card area-action" aria-label="Generate">
        <div class="action-summary">
          <p class="action-name">
            <span class="mono">{{ finalFileName(settings.baseName, settings.format) }}</span>
            <span v-if="files.length" class="pill">
              {{ t.files.count(files.length) }} · {{ formatBytes(totalBytes) }}
            </span>
          </p>
          <p v-if="startHint" class="hint">{{ startHint }}</p>
          <p v-if="selectionError" class="alert danger" role="alert">{{ selectionError }}</p>
        </div>
        <button
          type="button"
          class="button primary large"
          :disabled="!canStart"
          @click="generate"
        >
          <svg v-if="!running" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
            <path d="M12 3v12m0 0 4-4m-4 4-4-4" stroke-linecap="round" stroke-linejoin="round" />
            <path d="M5 17v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2" stroke-linecap="round" />
          </svg>
          <span>{{ running ? (stage ? t.task.stages[stage] : t.task.title) : t.actions.start }}</span>
        </button>
      </section>

      <TaskStatus
        class="area-task"
        :t="t"
        :phase="phase"
        :stage="stage"
        :format="settings.format"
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
  </div>
</template>
