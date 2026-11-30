export const APP_VERSION = '0.2.0'

/** Default maximum total input size, in MiB. */
export const DEFAULT_MAX_TOTAL_MB = 256

/** Hard ceiling for deployment-time query overrides. */
export const MAX_TOTAL_MB_CEILING = 1024

function clampMb(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isFinite(value) || value <= 0) return fallback
  return Math.min(Math.max(Math.round(value), 1), MAX_TOTAL_MB_CEILING)
}

/**
 * Resolve the input size limit. Deployers can set VITE_MAX_TOTAL_SIZE_MB at build
 * time; `?maxSizeMb=` is a runtime override used for deployment tuning and E2E
 * tests. Both are clamped to 1..1024 MiB.
 */
export function resolveMaxTotalMb(
  envValue: string | undefined = import.meta.env.VITE_MAX_TOTAL_SIZE_MB,
  search: string = typeof window === 'undefined' ? '' : window.location.search,
): number {
  const envMb = envValue === undefined || envValue === '' ? undefined : Number(envValue)
  const fallback = clampMb(envMb, DEFAULT_MAX_TOTAL_MB)
  const params = new URLSearchParams(search)
  const query = params.get('maxSizeMb')
  if (query === null) return fallback
  const parsed = Number(query)
  return clampMb(parsed, fallback)
}

export function resolveMaxTotalBytes(
  envValue?: string,
  search?: string,
): number {
  return resolveMaxTotalMb(envValue, search) * 1024 * 1024
}
