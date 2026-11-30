const BASE64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

export type PasswordBits = 128 | 256

export function bytesToBase64Url(bytes: Uint8Array): string {
  let output = ''
  for (let index = 0; index < bytes.length; index += 3) {
    const a = bytes[index]
    const b = index + 1 < bytes.length ? bytes[index + 1] : undefined
    const c = index + 2 < bytes.length ? bytes[index + 2] : undefined
    output += BASE64URL_ALPHABET[a >> 2]
    output += BASE64URL_ALPHABET[((a & 0x03) << 4) | ((b ?? 0) >> 4)]
    if (b !== undefined) {
      output += BASE64URL_ALPHABET[((b & 0x0f) << 2) | ((c ?? 0) >> 6)]
    }
    if (c !== undefined) {
      output += BASE64URL_ALPHABET[c & 0x3f]
    }
  }
  return output
}

/**
 * Generates a cryptographically random password using crypto.getRandomValues.
 * 128 bit -> 22 Base64URL characters, 256 bit -> 43 characters.
 */
export function generateRandomPassword(bits: PasswordBits): string {
  if (bits !== 128 && bits !== 256) {
    throw new Error('Unsupported password entropy')
  }
  if (!globalThis.crypto?.getRandomValues) {
    throw new Error('crypto.getRandomValues is unavailable')
  }
  const bytes = new Uint8Array(bits / 8)
  globalThis.crypto.getRandomValues(bytes)
  return bytesToBase64Url(bytes)
}
