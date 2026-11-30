<script setup lang="ts">
import { computed, ref } from 'vue'
import { Delete, DocumentAdd, FolderOpened, UploadFilled } from '@element-plus/icons-vue'
import type { Messages } from '../lib/i18n'
import type { SelectedFile, SourceType } from '../lib/domain'
import {
  FileSelectionError,
  entriesFromFileList,
  readDroppedFiles,
  totalSize,
  type RawFileEntry,
} from '../lib/files'
import { formatBytes } from '../lib/format'

const props = defineProps<{
  files: SelectedFile[]
  maxBytes: number
  disabled: boolean
  sourceType: SourceType
  t: Messages
}>()

const emit = defineEmits<{
  add: [entries: RawFileEntry[]]
  remove: [path: string]
  clear: []
  error: [error: FileSelectionError]
}>()

const fileInput = ref<HTMLInputElement | null>(null)
const folderInput = ref<HTMLInputElement | null>(null)
const dragging = ref(false)
let dragDepth = 0

const isFolderMode = computed(() => props.sourceType === 'folder')
const isSingleMode = computed(() => props.sourceType === 'single')
const total = computed(() => totalSize(props.files))
const tooLarge = computed(() => total.value > props.maxBytes)
const limitLabel = computed(() => formatBytes(props.maxBytes))
const dropText = computed(() =>
  isFolderMode.value
    ? props.t.files.dropFolder
    : isSingleMode.value
      ? props.t.files.dropSingle
      : props.t.files.dropMulti,
)

function openPicker(): void {
  if (props.disabled) return
  if (isFolderMode.value) folderInput.value?.click()
  else fileInput.value?.click()
}

function onInputChange(event: Event): void {
  const input = event.target as HTMLInputElement
  if (input.files && input.files.length > 0) {
    emit('add', entriesFromFileList(input.files))
  }
  input.value = ''
}

function onDragEnter(): void {
  if (props.disabled) return
  dragDepth += 1
  dragging.value = true
}

function onDragLeave(): void {
  dragDepth = Math.max(0, dragDepth - 1)
  if (dragDepth === 0) dragging.value = false
}

async function onDrop(event: DragEvent): Promise<void> {
  dragDepth = 0
  dragging.value = false
  if (props.disabled || !event.dataTransfer) return
  try {
    const entries = await readDroppedFiles(event.dataTransfer, {
      allowFiles: !isFolderMode.value,
      allowDirectories: isFolderMode.value,
    })
    if (entries.length > 0) emit('add', entries)
  } catch (error) {
    if (error instanceof FileSelectionError) {
      emit('error', error)
    } else {
      emit('error', new FileSelectionError('INVALID_PATH', String(error)))
    }
  }
}
</script>

<template>
  <el-card class="web-card file-card" shadow="never">
    <template #header>
      <div class="card-heading">
        <span>{{ t.files.title }}</span>
        <el-tag v-if="files.length" type="info" effect="dark" round>
          {{ t.files.count(files.length) }}
        </el-tag>
      </div>
    </template>

    <div
      class="drop-zone"
      :class="{ 'is-dragging': dragging, 'is-disabled': disabled }"
      @dragenter.prevent="onDragEnter"
      @dragover.prevent
      @dragleave.prevent="onDragLeave"
      @drop.prevent="onDrop"
    >
      <el-icon class="drop-icon"><UploadFilled /></el-icon>
      <p class="drop-title">{{ dropText }}</p>
      <el-button :icon="isFolderMode ? FolderOpened : DocumentAdd" :disabled="disabled" @click="openPicker">
        {{ isFolderMode ? t.files.chooseFolder : t.files.chooseFiles }}
      </el-button>
      <p class="drop-limit">{{ t.files.limit(limitLabel) }}</p>

      <input
        ref="fileInput"
        class="visually-hidden"
        type="file"
        :multiple="!isSingleMode"
        :disabled="disabled || isFolderMode"
        @change="onInputChange"
      />
      <input
        ref="folderInput"
        class="visually-hidden"
        type="file"
        multiple
        webkitdirectory
        directory
        :disabled="disabled || !isFolderMode"
        @change="onInputChange"
      />
    </div>

    <el-alert
      v-if="tooLarge"
      class="file-alert"
      type="error"
      :closable="false"
      show-icon
      :title="t.files.tooLarge(formatBytes(total), limitLabel)"
    />

    <div class="file-summary">
      <div class="file-summary-left">
        <el-tag v-if="files.length" effect="plain" round>
          {{ t.files.count(files.length) }}
        </el-tag>
        <span class="muted">
          {{ files.length ? `${t.files.total} ${formatBytes(total)}` : t.files.empty }}
        </span>
      </div>
      <el-button v-if="files.length" link type="primary" :disabled="disabled" @click="emit('clear')">
        {{ t.files.clear }}
      </el-button>
    </div>

    <el-table
      v-if="files.length"
      class="file-table"
      :data="files"
      row-key="path"
      size="small"
      max-height="320"
      :show-header="false"
    >
      <el-table-column prop="path" min-width="0" show-overflow-tooltip />
      <el-table-column width="96" align="right">
        <template #default="{ row }">
          <span class="muted">{{ formatBytes(row.size) }}</span>
        </template>
      </el-table-column>
      <el-table-column width="52" align="right">
        <template #default="{ row }">
          <el-tooltip :content="t.files.remove" placement="top">
            <el-button
              link
              type="danger"
              :icon="Delete"
              :disabled="disabled"
              :aria-label="`${t.files.remove}: ${row.path}`"
              @click="emit('remove', row.path)"
            />
          </el-tooltip>
        </template>
      </el-table-column>
    </el-table>

    <p class="hint">{{ t.files.pathNotice }}</p>
    <p class="hint">{{ t.files.folderNote }}</p>
  </el-card>
</template>
