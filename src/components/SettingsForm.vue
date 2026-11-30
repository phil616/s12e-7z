<script setup lang="ts">
import { computed } from 'vue'
import { ElMessage } from 'element-plus'
import {
  CopyDocument,
  Document,
  Files,
  FolderOpened,
  InfoFilled,
  MagicStick,
} from '@element-plus/icons-vue'
import type {
  CompressionLevel,
  OutputFormat,
  SourceType,
} from '../lib/domain'
import { COMPRESSION_LEVELS } from '../lib/domain'
import { ARCHIVE_EXTENSIONS, sanitizeBaseName } from '../lib/archive'
import { generateRandomPassword, type PasswordBits } from '../lib/password'
import type { Messages } from '../lib/i18n'

const props = defineProps<{
  t: Messages
  disabled: boolean
}>()

const sourceType = defineModel<SourceType>('sourceType', { required: true })
const format = defineModel<OutputFormat>('format', { required: true })
const baseName = defineModel<string>('baseName', { required: true })
const level = defineModel<CompressionLevel>('level', { required: true })
const encrypt = defineModel<boolean>('encrypt', { required: true })
const encryptHeader = defineModel<boolean>('encryptHeader', { required: true })
const password = defineModel<string>('password', { required: true })
const confirm = defineModel<string>('confirm', { required: true })

const suffix = computed(() => ARCHIVE_EXTENSIONS[format.value])
const modeSummary = computed(() => props.t.modes.summary(sourceType.value, encrypt.value))
const sourceDescription = computed(() => {
  if (sourceType.value === 'single') return props.t.modes.singleDesc
  if (sourceType.value === 'multi') return props.t.modes.multiDesc
  return props.t.modes.folderDesc
})
const formatDescription = computed(() =>
  format.value === 'exe' ? props.t.settings.formatExeDesc : props.t.settings.format7zDesc,
)
const confirmError = computed(() =>
  confirm.value.length > 0 && password.value !== confirm.value ? props.t.settings.mismatch : '',
)
const passwordError = computed(() =>
  encrypt.value && password.value.length === 0 && confirm.value.length > 0
    ? props.t.settings.required
    : '',
)

function onGenerate(bits: PasswordBits): void {
  try {
    const value = generateRandomPassword(bits)
    password.value = value
    confirm.value = value
  } catch {
    ElMessage.error(props.t.errors.codes.WEB_CRYPTO_UNAVAILABLE)
  }
}

async function copyPassword(): Promise<void> {
  if (!password.value) return
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable')
    await navigator.clipboard.writeText(password.value)
    ElMessage.success(props.t.settings.copied)
  } catch {
    ElMessage.error(props.t.settings.copyFailed)
  }
}
</script>

<template>
  <el-card class="web-card settings-card" shadow="never">
    <template #header>
      <div class="card-heading">
        <span>{{ t.settings.title }}</span>
        <el-tag :type="encrypt ? 'success' : 'warning'" effect="dark" round>
          {{ modeSummary }}
        </el-tag>
      </div>
    </template>

    <el-form label-position="top" @submit.prevent>
      <el-form-item :label="t.modes.source">
        <el-radio-group v-model="sourceType" :disabled="disabled" class="mode-group">
          <el-radio-button value="single">
            <el-icon><Document /></el-icon>
            <span>{{ t.modes.single }}</span>
          </el-radio-button>
          <el-radio-button value="multi">
            <el-icon><Files /></el-icon>
            <span>{{ t.modes.multi }}</span>
          </el-radio-button>
          <el-radio-button value="folder">
            <el-icon><FolderOpened /></el-icon>
            <span>{{ t.modes.folder }}</span>
          </el-radio-button>
        </el-radio-group>
      </el-form-item>
      <p class="hint form-hint">{{ sourceDescription }}</p>

      <el-form-item :label="t.settings.format">
        <el-radio-group v-model="format" :disabled="disabled" class="mode-group">
          <el-radio-button value="7z">{{ t.settings.format7z }}</el-radio-button>
          <el-radio-button value="exe">{{ t.settings.formatExe }}</el-radio-button>
        </el-radio-group>
      </el-form-item>
      <p class="hint form-hint">{{ formatDescription }}</p>

      <el-form-item :label="t.settings.name">
        <el-input
          id="output-name"
          v-model="baseName"
          :disabled="disabled"
          maxlength="80"
          spellcheck="false"
          autocomplete="off"
          @blur="baseName = sanitizeBaseName(baseName)"
        >
          <template #append>{{ suffix }}</template>
        </el-input>
      </el-form-item>

      <el-form-item :label="t.settings.level">
        <el-select id="compression-level" v-model="level" :disabled="disabled" class="full-width">
          <el-option
            v-for="value in COMPRESSION_LEVELS"
            :key="value"
            :label="t.settings.levels[value]"
            :value="value"
          />
        </el-select>
      </el-form-item>

      <el-form-item :label="t.modes.encrypt">
        <div class="encrypt-row">
          <el-switch v-model="encrypt" :disabled="disabled" />
          <el-tag :type="encrypt ? 'success' : 'info'" effect="plain" round>
            {{ encrypt ? t.modes.encryptOn : t.modes.encryptOff }}
          </el-tag>
          <el-tooltip :content="t.modes.encryptionHint" placement="top">
            <el-icon class="info-icon"><InfoFilled /></el-icon>
          </el-tooltip>
        </div>
      </el-form-item>

      <template v-if="encrypt">
        <el-form-item :label="t.settings.password" :error="passwordError">
          <el-input
            id="password"
            v-model="password"
            type="password"
            show-password
            :placeholder="t.settings.passwordPlaceholder"
            :disabled="disabled"
            autocomplete="new-password"
            spellcheck="false"
            maxlength="256"
          >
            <template #append>
              <el-button
                :icon="CopyDocument"
                :disabled="disabled || !password"
                :aria-label="t.settings.copy"
                @click="copyPassword"
              />
            </template>
          </el-input>
        </el-form-item>

        <el-form-item :label="t.settings.confirm" :error="confirmError">
          <el-input
            id="confirm-password"
            v-model="confirm"
            type="password"
            show-password
            :placeholder="t.settings.confirmPlaceholder"
            :disabled="disabled"
            autocomplete="new-password"
            spellcheck="false"
            maxlength="256"
          />
        </el-form-item>

        <div class="random-row">
          <el-button :icon="MagicStick" :disabled="disabled" @click="onGenerate(128)">
            {{ t.settings.generate128 }}
          </el-button>
          <el-button :icon="MagicStick" :disabled="disabled" @click="onGenerate(256)">
            {{ t.settings.generate256 }}
          </el-button>
        </div>

        <el-form-item>
          <div class="header-encryption-row">
            <el-switch v-model="encryptHeader" :disabled="disabled" />
            <span>{{ t.settings.headerEncryption }}</span>
            <el-tooltip :content="t.settings.headerEncryptionHint" placement="top">
              <el-icon class="info-icon"><InfoFilled /></el-icon>
            </el-tooltip>
          </div>
        </el-form-item>

        <el-alert
          class="settings-alert"
          type="info"
          :closable="false"
          show-icon
          :title="t.settings.cryptoNote"
        />
      </template>

      <el-alert
        v-else
        class="settings-alert"
        type="warning"
        :closable="false"
        show-icon
        :title="t.settings.unencryptedNote"
      />

      <el-alert
        v-if="format === 'exe'"
        class="settings-alert"
        type="warning"
        :closable="false"
        show-icon
        :title="t.settings.exeWarning"
      />
    </el-form>
  </el-card>
</template>
