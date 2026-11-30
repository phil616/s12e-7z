import { Web7zError } from './errors'

/** SHA-256 using Web Crypto. Requires a secure context (HTTPS or localhost). */
export async function sha256Hex(data: BufferSource): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Web7zError(
      'WEB_CRYPTO_UNAVAILABLE',
      'Web Crypto is unavailable; serve the app over HTTPS or from localhost.',
    )
  }
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}
