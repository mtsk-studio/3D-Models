import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three'

// Project the static mesh onto the floor once. Lower surfaces cast denser,
// tighter shadows. This texture stays fixed while the camera moves.
export function groundShadow(object, bounds, radius) {
  const center = bounds.getCenter(new Vector3())
  const width = radius * 3.6,
    resolution = 512
  const offset = resolution / 2,
    scale = resolution / width
  const make = () => {
    const c = document.createElement('canvas')
    c.width = c.height = resolution
    return c.getContext('2d')
  }
  const mask = make(),
    floor = make()
  const layers = [[], [], []]
  const v = new Vector3()
  let faces = 0
  object.traverseVisible((m) => {
    if (m.isMesh) faces += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3
  })
  // For dense architectural models, only contact geometry contributes to
  // the floor silhouette. Avoid projecting every roof tile onto the floor.
  const dense = faces > 100000
  const cutoff = bounds.min.y + radius * 0.06
  object.traverseVisible((mesh) => {
    if (!mesh.isMesh) return
    if (dense) {
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
      if (mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld).min.y > cutoff) return
    }
    const { attributes, index } = mesh.geometry
    const positions = attributes.position,
      points = []
    for (let i = 0; i < positions.count; i++) {
      v.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld)
      points.push([
        (v.x - center.x) * scale + offset,
        (v.z - center.z) * scale + offset,
        (v.y - bounds.min.y) / radius,
      ])
    }
    const at = (i) => points[index ? index.getX(i) : i]
    for (let i = 0; i < (index?.count ?? points.length); i += 3) {
      let a = at(i),
        b = at(i + 1),
        c = at(i + 2)
      if (dense && Math.min(a[2], b[2], c[2]) > 0.06) continue
      // Keep a consistent winding for overlapping silhouettes.
      if ((b[0] - a[0]) * (c[1] - a[1]) < (b[1] - a[1]) * (c[0] - a[0])) [b, c] = [c, b]
      const h = (a[2] + b[2] + c[2]) / 3
      const layer = layers[h < 0.11 ? 0 : h < 0.44 ? 1 : 2]
      // Bound the complexity of each fill for software renderers.
      if (!layer.length || i % 192 === 0) layer.push(new Path2D())
      const path = layer.at(-1)
      path.moveTo(a[0], a[1])
      path.lineTo(b[0], b[1])
      path.lineTo(c[0], c[1])
      path.closePath()
    }
  })
  ;[
    [3, 0.25, 1],
    [12, 0.2, 4],
    [30, 0.14, 13],
  ].forEach(([blur, opacity, offset], i) => {
    for (const path of layers[i]) mask.fill(path)
    floor.globalAlpha = opacity
    floor.filter = 'blur(' + blur + 'px)'
    floor.drawImage(mask.canvas, offset, -offset * 0.57)
  })
  const map = new CanvasTexture(floor.canvas)
  // Black silhouettes modulate light through the alpha channel.
  const plane = new Mesh(
    new PlaneGeometry(width, width),
    new MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
  )
  plane.rotation.x = -Math.PI / 2
  plane.position.set(center.x, bounds.min.y - radius * 0.0002, center.z)
  return plane
}
