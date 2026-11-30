import type { TaskStage } from './domain'

export type UiPhase = 'idle' | TaskStage | 'done' | 'cancelled' | 'error'

export const RUNNING_PHASES: readonly UiPhase[] = [
  'initializing',
  'preparing',
  'compressing',
  'assembling',
]

export function isRunningPhase(phase: UiPhase): phase is TaskStage {
  return RUNNING_PHASES.includes(phase)
}
