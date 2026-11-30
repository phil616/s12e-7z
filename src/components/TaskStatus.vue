<script setup lang="ts">
import { computed } from 'vue'
import type { OutputFormat, TaskResult, TaskStage } from '../lib/domain'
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
const statusLabel = computed(() => {
  if (props.phase === 'idle') return props.t.task.idle
  if (running.value) return props.t.task.stages[props.phase as TaskStage]
  if (props.phase === 'done') return props.t.task.done
  if (props.phase === 'cancelled') return props.t.task.cancelled
  return props.t.task.failed
})
const errorText = computed(() => {
  if (!props.error) return ''
  return props.t.errors.codes[props.error.code] ?? props.error.message
})

function stageState(index: number): 'done' | 'active' | 'pending' {
  if (props.phase === 'done' || index < currentIndex.value) return 'done'
  if (running.value && index === currentIndex.value) return 'active'
  return 'pending'
}
</script>

<template>
  <section class="card task-card" aria-labelledby="task-title" aria-live="polite">
    <div class="card-heading">
      <h2 id="task-title">{{ t.task.title }}</h2>
      <span v-if="elapsedSeconds > 0" class="pill">
        {{ t.task.elapsed(formatDuration(elapsedSeconds)) }}
      </span>
    </div>

    <div class="task-status">
      <span class="status-dot" :class="phase" aria-hidden="true"></span>
      <span class="status-text">{{ statusLabel }}</span>
    </div>

    <ol v-if="running || phase === 'done'" class="stage-list">
      <li v-for="(item, index) in visibleStages" :key="item" class="stage-item" :class="stageState(index)">
        <span class="stage-marker" aria-hidden="true">
          <svg v-if="stageState(index) === 'done'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
            <path d="m5 12 4.5 4.5L19 7" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          <span v-else>{{ index + 1 }}</span>
        </span>
        <span>{{ t.task.stages[item] }}</span>
      </li>
    </ol>

    <div v-if="running" class="progress-block">
      <div class="indeterminate" role="progressbar" aria-valuetext="indeterminate">
        <span></span>
      </div>
      <p class="hint">{{ t.task.indeterminate }}</p>
      <p class="hint">{{ t.task.cancelHint }}</p>
      <button type="button" class="button danger" @click="emit('cancel')">
        {{ t.actions.cancel }}
      </button>
    </div>

    <div v-else-if="phase === 'done' && result" class="result-block">
      <h3>{{ t.result.title }}</h3>
      <dl class="result-grid">
        <dt>{{ t.result.name }}</dt>
        <dd class="mono">{{ result.filename }}</dd>
        <dt>{{ t.result.size }}</dt>
        <dd>{{ formatBytes(result.size) }}</dd>
        <dt>{{ t.result.hash }}</dt>
        <dd class="mono hash">{{ result.archiveSha256 }}</dd>
      </dl>
      <p class="hint">{{ result.format === 'exe' ? t.result.exeNote : t.result.note7z }}</p>
      <div class="result-actions">
        <button type="button" class="button primary" :disabled="!downloadUrl" @click="emit('download')">
          {{ t.result.download }}
        </button>
        <button type="button" class="button secondary" @click="emit('newTask')">
          {{ t.actions.newTask }}
        </button>
      </div>
    </div>

    <div v-else-if="phase === 'error' && error" class="error-block" role="alert">
      <h3>{{ t.errors.title }}</h3>
      <p>{{ errorText }}</p>
      <p class="hint mono">{{ t.errors.code }}: {{ error.code }}</p>
      <details v-if="error.detail">
        <summary>{{ t.errors.detail }}</summary>
        <pre class="detail-pre">{{ error.detail }}</pre>
      </details>
      <button type="button" class="button secondary" @click="emit('newTask')">
        {{ t.actions.newTask }}
      </button>
    </div>

    <div v-else-if="phase === 'cancelled'" class="cancelled-block">
      <p>{{ t.task.cancelled }}</p>
      <button type="button" class="button secondary" @click="emit('newTask')">
        {{ t.actions.newTask }}
      </button>
    </div>

    <p v-else class="hint">{{ t.task.idle }}</p>
  </section>
</template>
