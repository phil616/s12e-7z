import manifest from '../../assets.manifest.json'

export const ASSET_MANIFEST = manifest

export interface AssetUrls {
  wasmJsUrl: string
  wasmBinaryUrl: string
  sfxUrl: string
}

/**
 * Resolve asset URLs against the deployed base directory. Works for root and
 * sub-path hosting as long as the document is served from a directory URL.
 */
export function resolveAssetUrls(baseUri: string): AssetUrls {
  const directory = new URL('.', baseUri).href
  return {
    wasmJsUrl: new URL(`wasm/${manifest.sevenZipWasm.js.file}`, directory).href,
    wasmBinaryUrl: new URL(`wasm/${manifest.sevenZipWasm.wasm.file}`, directory).href,
    sfxUrl: new URL(`sfx/${manifest.sfx.module}`, directory).href,
  }
}
