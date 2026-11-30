<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Messages } from '../lib/i18n'
import type { SelectedFile } from '../lib/domain'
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

const total = computed(() => totalSize(props.files))
const tooLarge = computed(() => total.value > props.maxBytes)
const limitLabel = computed(() => formatBytes(props.maxBytes))

function openFilePicker(): void {
  if (!props.disabled) fileInput.value?.click()
}

function openFolderPicker(): void {
  if (!props.disabled) folderInput.value?.click()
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
    const entries = await readDroppedFiles(event.dataTransfer)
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
  <section class="card file-card" aria-labelledby="files-title">
    <div class="card-heading">
      <h2 id="files-title">{{ t.files.title }}</h2>
      <span v-if="files.length" class="pill">{{ t.files.count(files.length) }}</span>
    </div>

    <div
      class="drop-zone"
      :class="{ 'is-dragging': dragging, 'is-disabled': disabled }"
      @dragenter.prevent="onDragEnter"
      @dragover.prevent
      @dragleave.prevent="onDragLeave"
      @drop.prevent="onDrop"
    >
      <div class="drop-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">
          <path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H10l2 2h6.5A2.5 2.5 0 0 1 21 9.5v7A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5v-9Z" />
          <path d="M12 11v5m0-5 2 2m-2-2-2 2" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </div>
      <p class="drop-title">{{ t.files.drop }}</p>
      <div class="drop-actions">
        <button type="button" class="button secondary" :disabled="disabled" @click="openFilePicker">
          {{ t.files.chooseFiles }}
        </button>
        <button type="button" class="button secondary" :disabled="disabled" @click="openFolderPicker">
          {{ t.files.chooseFolder }}
        </button>
      </div>
      <p class="drop-limit">{{ t.files.limit(limitLabel) }}</p>
      <input
        ref="fileInput"
        class="visually-hidden"
        type="file"
        multiple
        :disabled="disabled"
        @change="onInputChange"
      />
      <input
        ref="folderInput"
        class="visually-hidden"
        type="file"
        multiple
        webkitdirectory
        directory
        :disabled="disabled"
        @change="onInputChange"
      />
    </div>

    <p v-if="tooLarge" class="alert danger" role="alert">
      {{ t.files.tooLarge(formatBytes(total), limitLabel) }}
    </p>

    <div class="file-summary">
      <span v-if="files.length" class="muted">
        {{ t.files.count(files.length) }} · {{ t.files.total }} {{ formatBytes(total) }}
      </span>
      <span v-else class="muted">{{ t.files.empty }}</span>
      <button
        v-if="files.length"
        type="button"
        class="text-button"
        :disabled="disabled"
        @click="emit('clear')"
      >
        {{ t.files.clear }}
      </button>
    </div>

    <ul v-if="files.length" class="file-list">
      <li v-for="file in files" :key="file.path" class="file-row">
        <span class="file-glyph" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">
            <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" />
            <path d="M14 3v5h5" />
          </svg>
        </span>
        <span class="file-path" :title="file.path">{{ file.path }}</span>
        <span class="file-size">{{ formatBytes(file.size) }}</span>
        <button
          type="button"
          class="icon-button"
          :title="t.files.remove"
          :aria-label="`${t.files.remove}: ${file.path}`"
          :disabled="disabled"
          @click="emit('remove', file.path)"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" stroke-linecap="round" />
          </svg>
        </button>
      </li>
    </ul>

    <p class="hint">{{ t.files.pathNotice }}</p>
    <p class="hint">{{ t.files.folderNote }}</p>
  </section>
</template>
