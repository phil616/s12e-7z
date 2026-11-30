import type { TaskStage } from './domain'
import type {
  TaskOutcome,
  WorkerResponse,
  WorkerStartRequest,
} from './worker-protocol'

export interface ArchiveTaskCallbacks {
  onStage?: (stage: TaskStage) => void
}

export interface ArchiveTaskHandle {
  promise: Promise<TaskOutcome>
  cancel: () => void
}

class CancelledOutcome {
  readonly status = 'cancelled' as const
}

/**
 * One worker per task. The worker is always terminated once the task settles,
 * which releases the WASM instance and the password it held.
 */
export function startArchiveTask(
  request: WorkerStartRequest,
  callbacks: ArchiveTaskCallbacks = {},
): ArchiveTaskHandle {
  let worker: Worker
  try {
    worker = new Worker(new URL('../workers/archive.worker.ts', import.meta.url), {
      type: 'module',
      name: 'web7z-archive',
    })
  } catch (error) {
    return {
      promise: Promise.resolve({
        status: 'error',
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Unable to start the background worker',
          detail: error instanceof Error ? error.message : String(error),
        },
      }),
      cancel: () => {},
    }
  }

  let settled = false
  let resolvePromise!: (outcome: TaskOutcome) => void
  const promise = new Promise<TaskOutcome>((resolve) => {
    resolvePromise = resolve
  })

  const finish = (outcome: TaskOutcome): void => {
    if (settled) return
    settled = true
    worker.terminate()
    resolvePromise(outcome)
  }

  worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
    const message = event.data
    if (message.type === 'stage') {
      callbacks.onStage?.(message.stage)
      return
    }
    if (message.type === 'result') {
      finish({ status: 'done', result: message.result })
      return
    }
    finish({
      status: 'error',
      error: { code: message.code, message: message.message, detail: message.detail },
    })
  }

  worker.onerror = (event) => {
    finish({
      status: 'error',
      error: {
        code: 'INTERNAL_ERROR',
        message: event.message || 'The background worker crashed',
      },
    })
  }

  worker.onmessageerror = () => {
    finish({
      status: 'error',
      error: { code: 'INTERNAL_ERROR', message: 'Unable to read the worker response' },
    })
  }

  worker.postMessage(request)

  return {
    promise,
    cancel: () => finish(new CancelledOutcome()),
  }
}
