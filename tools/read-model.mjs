import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

// Skip image decoding in Node. Geometry, transforms and material counts are
// unchanged and the bytes served to visitors are always the original file.
export async function readModel(bytes) {
  const loader = new GLTFLoader()
  // Override the WebP plugin too. It runs before the generic texture hook.
  for (const name of ['EXT_texture_webp', 'GeometryOnly'])
    loader.register(() => ({ name, loadTexture: async () => null }))
  const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  const { scene } = await loader.parseAsync(data, '')
  return scene
}
