<script setup lang="ts">
import { computed } from 'vue'
import { Close, Download, Monitor, RefreshLeft } from '@element-plus/icons-vue'
import type { OutputFormat, SourceType, TaskResult, TaskStage } from '../lib/domain'
import { TASK_STAGES } from '../lib/domain'
import type { Messages } from '../lib/i18n'
import type { UiPhase } from '../lib/ui'
import { isRunningPhase } from '../lib/ui'
import type { TaskFailure } from '../lib/worker-protocol'
import { formatBytes, formatDuration } from '../lib/format'

const props = defineProps<{
  t: Messages
  phase: UiPhase
  stage: TaskStage | null
  format: OutputFormat
  sourceType: SourceType
  encrypted: boolean
  elapsedSeconds: number
  result: TaskResult | null
  error: TaskFailure | null
  downloadUrl: string | null
}>()

const emit = defineEmits<{
  cancel: []
  download: []
  newTask: []
}>()

const running = computed(() => isRunningPhase(props.phase))
const visibleStages = computed(() =>
  props.format === 'exe' ? TASK_STAGES : TASK_STAGES.slice(0, 3),
)
const currentIndex = computed(() => {
  if (props.phase === 'done') return visibleStages.value.length
  if (!props.stage) return 0
  return visibleStages.value.indexOf(props.stage)
})
const activeStep = computed(() =>
  props.phase === 'done' ? visibleStages.value.length : Math.max(0, currentIndex.value),
)
const stepStatus = computed(() => (props.phase === 'done' ? 'success' : 'process'))
const statusLabel = computed(() => {
  if (props.phase === 'idle') return props.t.task.idle
  if (running.value) return props.t.task.stages[props.phase as TaskStage]
  if (props.phase === 'done') return props.t.task.done
  if (props.phase === 'cancelled') return props.t.task.cancelled
  return props.t.task.failed
})
const statusType = computed(() => {
  if (props.phase === 'done') return 'success'
  if (props.phase === 'error') return 'danger'
  if (props.phase === 'cancelled') return 'warning'
  if (props.phase === 'idle') return 'info'
  return 'primary'
})
const modeSummary = computed(() => props.t.modes.summary(props.sourceType, props.encrypted))
const errorText = computed(() => {
  if (!props.error) return ''
  return props.t.errors.codes[props.error.code] ?? props.error.message
})
const resultNote = computed(() => {
  if (!props.result) return ''
  if (props.result.format === 'exe') {
    return props.encrypted ? props.t.result.exeEncryptedNote : props.t.result.exePlainNote
  }
  return props.t.result.note7z
})

function stageTitle(item: TaskStage): string {
  if (item === 'compressing' && !props.encrypted) return props.t.task.compressingPlain
  return props.t.task.stages[item]
}
</script>

<template>
  <el-card class="web-card task-card" shadow="never" aria-live="polite" :aria-busy="running">
    <template #header>
      <div class="card-heading">
        <h3 class="heading-label">
          <el-icon><Monitor /></el-icon>{{ t.task.title }}
        </h3>
        <div class="status-tags">
          <el-tag v-if="phase !== 'idle'" effect="plain" round>{{ modeSummary }}</el-tag>
          <el-tag v-if="phase === 'idle'" type="info" effect="plain">{{ t.task.idle }}</el-tag>
          <template v-else>
            <el-tag :type="encrypted ? 'success' : 'warning'" effect="plain" round>
              {{ encrypted ? t.modes.encryptedTag : t.modes.unencryptedTag }}
            </el-tag>
          </template>
          <el-tag v-if="elapsedSeconds > 0" type="info" effect="plain" round>
            {{ t.task.elapsed(formatDuration(elapsedSeconds)) }}
          </el-tag>
        </div>
      </div>
    </template>

    <div v-if="phase !== 'idle'" class="task-status-line">
      <el-tag :type="statusType" effect="dark" round>{{ statusLabel }}</el-tag>
    </div>

    <template v-if="running">
      <el-steps
        :active="activeStep"
        :process-status="stepStatus"
        finish-status="success"
        align-center
      >
        <el-step v-for="item in visibleStages" :key="item" :title="stageTitle(item)" />
      </el-steps>
      <el-progress
        class="task-progress"
        :percentage="0"
        :indeterminate="true"
        :show-text="false"
        :stroke-width="6"
      />
      <p class="hint">{{ t.task.indeterminate }}</p>
      <p class="hint">{{ t.task.cancelHint }}</p>
      <el-button type="danger" plain :icon="Close" @click="emit('cancel')">
        {{ t.actions.cancel }}
      </el-button>
    </template>

    <template v-else-if="phase === 'done' && result">
      <el-result icon="success" :title="t.result.title">
        <template #extra>
          <el-descriptions :column="1" border size="small" class="result-descriptions">
            <el-descriptions-item :label="t.result.name">
              <span class="mono">{{ result.filename }}</span>
            </el-descriptions-item>
            <el-descriptions-item :label="t.result.size">
              {{ formatBytes(result.size) }}
            </el-descriptions-item>
            <el-descriptions-item :label="t.result.encryption">
              <el-tag :type="encrypted ? 'success' : 'warning'" effect="plain" round>
                {{ encrypted ? t.result.encryptedValue : t.result.unencryptedValue }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item :label="t.result.hash">
              <span class="mono hash">{{ result.archiveSha256 }}</span>
            </el-descriptions-item>
          </el-descriptions>
          <p class="hint result-note">{{ resultNote }}</p>
          <div class="result-actions">
            <el-button
              type="primary"
              :icon="Download"
              :disabled="!downloadUrl"
              @click="emit('download')"
            >
              {{ t.result.download }}
            </el-button>
            <el-button :icon="RefreshLeft" @click="emit('newTask')">
              {{ t.actions.newTask }}
            </el-button>
          </div>
        </template>
      </el-result>
    </template>

    <template v-else-if="phase === 'error' && error">
      <el-result icon="error" :title="t.errors.title" :sub-title="errorText">
        <template #extra>
          <p class="hint mono">{{ t.errors.code }}: {{ error.code }}</p>
          <el-collapse v-if="error.detail" class="error-details">
            <el-collapse-item :title="t.errors.detail" name="detail">
              <pre class="detail-pre">{{ error.detail }}</pre>
            </el-collapse-item>
          </el-collapse>
          <el-button :icon="RefreshLeft" @click="emit('newTask')">
            {{ t.actions.newTask }}
          </el-button>
        </template>
      </el-result>
    </template>

    <template v-else-if="phase === 'cancelled'">
      <el-result icon="warning" :title="t.task.cancelled">
        <template #extra>
          <el-button :icon="RefreshLeft" @click="emit('newTask')">
            {{ t.actions.newTask }}
          </el-button>
        </template>
      </el-result>
    </template>

    <div v-else class="task-idle">
      <div class="task-idle-icon">
        <el-icon><Monitor /></el-icon>
      </div>
      <div>
        <strong>{{ t.task.idle }}</strong>
        <p>{{ t.workspace.taskHint }}</p>
      </div>
      <span class="idle-indicator" aria-hidden="true"><i></i><i></i><i></i></span>
    </div>
  </el-card>
</template>
