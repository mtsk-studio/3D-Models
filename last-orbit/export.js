import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { portableNova } from './portable.js'
import { forge } from './forge.js'

window.file = (async () => {
  const { root, blade, rings, line, rim } = forge()
  line.emissive.setHex(0x9d5514)
  rim.emissive.setHex(0xff770b)
  rim.emissiveIntensity = 3
  const halo = new T.Mesh(new T.TorusGeometry(48, 1.34, 10, 160), rim)
  halo.name = 'Solar_limb'
  root.add(halo)
  const addTracks = portableNova(root, blade)
  const animations = ['Dormant', 'Awakened', 'Eclipse', 'Supernova'].map((name, i) => {
    const tracks = [],
      duration = [2, 36, 6, 7][i]
    for (const [j, ring] of rings.entries()) {
      const times = [],
        values = []
      for (let k = 0; k <= 48; k++) {
        const t = k / 48
        const phase =
          i === 0
            ? 0
            : Math.PI *
              2 *
              t *
              [
                [0, 0, 0],
                [1, -1, 1],
                [2, -2, 1],
                [3, -2, 2],
              ][i][j]
        const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), ring.rotation.z + phase)
        times.push(t * duration)
        values.push(...q.toArray())
      }
      tracks.push(new T.QuaternionKeyframeTrack(ring.name + '.quaternion', times, values))
    }
    const radii = [
      [0.8, 0.8, 0.8],
      [1, 1.006, 1],
      [1, 1.08, 1],
      [1, 1.47, 1],
    ][i]
    tracks.push(
      new T.VectorKeyframeTrack(
        halo.name + '.scale',
        [0, duration * 0.5, duration],
        radii.flatMap((x) => [x, x, x]),
      ),
    )
    addTracks(tracks, i === 3, duration)
    return new T.AnimationClip(name, duration, tracks)
  })
  root.traverse((o) => {
    if (!o.isMesh) return
    const g = o.geometry
    if (!o.material.normalMap) {
      g.deleteAttribute('uv')
      return
    }
    g.computeTangents()
    const t = g.attributes.tangent,
      n = g.attributes.normal
    const normal = new T.Vector3(),
      tangent = new T.Vector3()
    for (let i = 0; i < t.count; i++) {
      tangent.fromBufferAttribute(t, i)
      if (tangent.lengthSq() > 0.99) continue
      normal.fromBufferAttribute(n, i)
      tangent
        .set(Math.abs(normal.x) < 0.93 ? 1 : 0, Math.abs(normal.x) < 0.93 ? 0 : 1, 0)
        .cross(normal)
        .normalize()
      t.setXYZW(i, tangent.x, tangent.y, tangent.z, 1)
    }
  })
  const bytes = await new GLTFExporter().parseAsync(root, { binary: true, animations })
  const reader = new FileReader()
  return new Promise((resolve, reject) => {
    reader.onload = () => resolve(reader.result.split(',')[1])
    reader.onerror = reject
    reader.readAsDataURL(new Blob([bytes]))
  })
})()
