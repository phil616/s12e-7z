#!/usr/bin/env node
/** Verifies all pinned third-party assets without writing anything. */
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const result = spawnSync(process.execPath, [path.join(root, 'scripts/sync-assets.mjs'), '--check'], {
  stdio: 'inherit',
  cwd: root,
})
process.exit(result.status ?? 1)
