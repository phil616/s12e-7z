<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import type { CompressionLevel, OutputFormat } from '../lib/domain'
import { COMPRESSION_LEVELS } from '../lib/domain'
import { ARCHIVE_EXTENSIONS, sanitizeBaseName } from '../lib/archive'
import { generateRandomPassword, type PasswordBits } from '../lib/password'
import type { Messages } from '../lib/i18n'

const props = defineProps<{
  t: Messages
  disabled: boolean
}>()

const format = defineModel<OutputFormat>('format', { required: true })
const baseName = defineModel<string>('baseName', { required: true })
const level = defineModel<CompressionLevel>('level', { required: true })
const encryptHeader = defineModel<boolean>('encryptHeader', { required: true })
const password = defineModel<string>('password', { required: true })
const confirm = defineModel<string>('confirm', { required: true })

const showPassword = ref(false)
const copyState = ref<'idle' | 'copied' | 'failed'>('idle')
const generationError = ref<string | null>(null)
let copyTimer: number | undefined

const suffix = computed(() => ARCHIVE_EXTENSIONS[format.value])
const levelValue = computed({
  get: () => String(level.value),
  set: (value: string) => {
    level.value = Number(value) as CompressionLevel
  },
})
const passwordMismatch = computed(
  () => confirm.value.length > 0 && password.value !== confirm.value,
)
const safeBaseName = computed(() => sanitizeBaseName(baseName.value))

function onBaseNameInput(event: Event): void {
  baseName.value = (event.target as HTMLInputElement).value
}

function generate(bits: PasswordBits): void {
  generationError.value = null
  try {
    const value = generateRandomPassword(bits)
    password.value = value
    confirm.value = value
    showPassword.value = true
    copyState.value = 'idle'
  } catch {
    generationError.value = props.t.errors.codes.WEB_CRYPTO_UNAVAILABLE
  }
}

async function copyPassword(): Promise<void> {
  if (!password.value) return
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable')
    await navigator.clipboard.writeText(password.value)
    copyState.value = 'copied'
  } catch {
    copyState.value = 'failed'
  }
  window.clearTimeout(copyTimer)
  copyTimer = window.setTimeout(() => {
    copyState.value = 'idle'
  }, 2500)
}

onBeforeUnmount(() => {
  window.clearTimeout(copyTimer)
})
</script>

<template>
  <section class="card settings-card" aria-labelledby="settings-title">
    <div class="card-heading">
      <h2 id="settings-title">{{ t.settings.title }}</h2>
    </div>

    <fieldset class="field-group" :disabled="disabled">
      <legend class="field-label">{{ t.settings.format }}</legend>
      <div class="format-grid">
        <label class="format-card" :class="{ selected: format === '7z' }">
          <input v-model="format" type="radio" name="format" value="7z" />
          <span class="format-name">{{ t.settings.format7z }}</span>
          <span class="format-desc">{{ t.settings.format7zDesc }}</span>
        </label>
        <label class="format-card" :class="{ selected: format === 'exe' }">
          <input v-model="format" type="radio" name="format" value="exe" />
          <span class="format-name">{{ t.settings.formatExe }}</span>
          <span class="format-desc">{{ t.settings.formatExeDesc }}</span>
        </label>
      </div>
    </fieldset>

    <div class="field-group">
      <label class="field-label" for="output-name">{{ t.settings.name }}</label>
      <div class="name-row">
        <input
          id="output-name"
          class="input"
          :value="baseName"
          :disabled="disabled"
          maxlength="80"
          spellcheck="false"
          autocomplete="off"
          @input="onBaseNameInput"
          @blur="baseName = safeBaseName"
        />
        <span class="name-suffix">{{ suffix }}</span>
      </div>
    </div>

    <div class="field-group">
      <label class="field-label" for="compression-level">{{ t.settings.level }}</label>
      <select
        id="compression-level"
        v-model="levelValue"
        class="input select"
        :disabled="disabled"
      >
        <option v-for="value in COMPRESSION_LEVELS" :key="value" :value="String(value)">
          {{ t.settings.levels[value] }}
        </option>
      </select>
    </div>

    <div class="field-group">
      <label class="field-label" for="password">{{ t.settings.password }}</label>
      <div class="password-row">
        <input
          id="password"
          v-model="password"
          class="input"
          :type="showPassword ? 'text' : 'password'"
          :placeholder="t.settings.passwordPlaceholder"
          :disabled="disabled"
          autocomplete="new-password"
          spellcheck="false"
        />
        <button
          type="button"
          class="button ghost small"
          :disabled="disabled"
          @click="showPassword = !showPassword"
        >
          {{ showPassword ? t.settings.hide : t.settings.show }}
        </button>
        <button
          type="button"
          class="button ghost small"
          :disabled="disabled || !password"
          @click="copyPassword"
        >
          {{ t.settings.copy }}
        </button>
      </div>
      <p v-if="copyState === 'copied'" class="hint success-text">{{ t.settings.copied }}</p>
      <p v-else-if="copyState === 'failed'" class="hint danger-text">{{ t.settings.copyFailed }}</p>

      <div class="random-row">
        <button type="button" class="button secondary small" :disabled="disabled" @click="generate(128)">
          {{ t.settings.generate128 }}
        </button>
        <button type="button" class="button secondary small" :disabled="disabled" @click="generate(256)">
          {{ t.settings.generate256 }}
        </button>
      </div>
      <p v-if="generationError" class="alert danger" role="alert">{{ generationError }}</p>
    </div>

    <div class="field-group">
      <label class="field-label" for="confirm-password">{{ t.settings.confirm }}</label>
      <input
        id="confirm-password"
        v-model="confirm"
        class="input"
        :type="showPassword ? 'text' : 'password'"
        :placeholder="t.settings.confirmPlaceholder"
        :disabled="disabled"
        autocomplete="new-password"
        spellcheck="false"
      />
      <p v-if="passwordMismatch" class="hint danger-text" role="alert">
        {{ t.settings.mismatch }}
      </p>
    </div>

    <div class="field-group">
      <label class="switch-row" for="header-encryption">
        <input id="header-encryption" v-model="encryptHeader" type="checkbox" :disabled="disabled" />
        <span class="switch" aria-hidden="true"></span>
        <span>
          <span class="switch-label">{{ t.settings.headerEncryption }}</span>
          <span class="hint">{{ t.settings.headerEncryptionHint }}</span>
        </span>
      </label>
    </div>

    <p class="note">{{ t.settings.cryptoNote }}</p>
    <p v-if="format === 'exe'" class="alert warning" role="note">
      {{ t.settings.exeWarning }}
    </p>
  </section>
</template>
