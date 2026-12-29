import { Box3, Group, MathUtils, Vector3, LoadingManager } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const sampleUrl = new URL('./crew.glb', import.meta.url)

// A visitor's pilot must be a self-contained binary glTF. Never resolve file
// names or external resources supplied by the visitor against the gallery.
export function pilotFormats(data) {
  const view = new DataView(data)
  if (
    data.byteLength < 20 ||
    view.getUint32(0, true) !== 0x46546c67 ||
    view.getUint32(4, true) !== 2 ||
    view.getUint32(8, true) !== data.byteLength ||
    view.getUint32(16, true) !== 0x4e4f534a
  )
    throw Error('Select a complete GLB 2.0 file.')
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, view.getUint32(12, true))))
  for (const resource of [...(json.buffers || []), ...(json.images || [])]) {
    if (resource.uri !== undefined && !/^data:/i.test(resource.uri))
      throw Error('Choose a GLB with all its textures and buffers embedded.')
  }
  return (json.extensionsUsed || [])
    .map(
      (name) =>
        ({
          KHR_draco_mesh_compression: 'Draco',
          EXT_meshopt_compression: 'Meshopt',
          KHR_meshopt_compression: 'Meshopt',
          KHR_texture_basisu: 'KTX2',
        })[name],
    )
    .filter(Boolean)
}

export function pilotSeat({ seat, renderer, free, signal, request }) {
  const mount = new Group()
  seat.add(mount)
  let person,
    version = 0,
    scale = 1
  function clear() {
    version++
    if (person) {
      mount.remove(person)
      free(person)
      person = null
    }
    request()
  }
  function adjust({ size, turn, height, depth, side }) {
    mount.rotation.y = MathUtils.degToRad(turn)
    mount.position.set(side / 100, height / 100, depth / 100)
    mount.scale.setScalar((scale * size) / 100)
    request()
  }
  async function load(file) {
    const id = ++version
    if (file?.size > 100_000_000) throw Error('Choose a pilot no larger than 100 MB.')
    const data = file
      ? await file.arrayBuffer()
      : await (await fetch(sampleUrl, { signal })).arrayBuffer()
    if (id !== version || signal.aborted) return false
    const formats = pilotFormats(data)
    const manager = new LoadingManager().setURLModifier((url) => {
      if (!/^(data|blob):/i.test(url)) throw Error('External resources are disabled.')
      return url
    })
    const loader = new GLTFLoader(manager)
    const release = formats.length
      ? (await import('./decoders.js')).configure(loader, renderer, formats)
      : null
    let scene
    try {
      scene = (await loader.parseAsync(data, '')).scene
    } finally {
      release?.()
    }
    if (id !== version || signal.aborted) {
      free(scene)
      return false
    }
    let hip
    scene.traverse((o) => {
      if (o.isLight || o.isCamera) o.visible = false
      if (o.isBone && /(?:pelvis|hips)$/i.test(o.name)) hip ??= o
    })
    scene.updateMatrixWorld(true)
    const bounds = new Box3().setFromObject(scene, true)
    const dims = bounds.getSize(new Vector3())
    if (bounds.isEmpty() || !Number.isFinite(dims.length()) || dims.length() <= 0) {
      free(scene)
      throw Error('This file has no visible pilot geometry.')
    }
    clear()
    person = scene
    scale = 1
    if (file) {
      const center = bounds.getCenter(new Vector3())
      const anchor = hip?.getWorldPosition(new Vector3()) || center
      if (!hip) {
        anchor.y = bounds.min.y + dims.y * 0.4
        anchor.z = bounds.min.z + dims.z * 0.27
      }
      scene.position.sub(anchor)
      const headroom = Math.max(bounds.max.y - anchor.y, dims.y * 0.35)
      scale = Math.min((seat.userData.eyeHeight + 0.15) / headroom, 0.86 / dims.x, 1.45 / dims.z)
    }
    mount.add(scene)
    request()
    return true
  }
  return {
    load,
    clear,
    adjust,
    show: (visible) => {
      mount.visible = visible
    },
    dispose() {
      clear()
      mount.removeFromParent()
    },
  }
}
