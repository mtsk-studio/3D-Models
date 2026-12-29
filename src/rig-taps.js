import { Raycaster, Vector2 } from 'three'

export function selectMeshes(parser, bindings) {
  const selected = new Map()
  for (const [object, meta] of parser.associations) {
    if (meta.nodes === undefined) continue
    for (const [name, { nodes }] of Object.entries(bindings)) {
      if (nodes.includes(meta.nodes))
        object.traverse((child) => {
          if (child.isMesh) selected.set(child, name)
        })
    }
  }
  return selected
}

export function bindTaps({ object, assets, renderer, camera, activeCamera, signal }, onSelect) {
  // Ignore orbit gestures. Raycast only on a short single-pointer tap, and stop
  // at the front visible surface so an occluded part cannot be activated.
  const ray = new Raycaster(),
    point = new Vector2(),
    canvas = renderer.domElement
  let down = null
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      down = e.isPrimary && e.button === 0 ? e : null
    },
    { signal },
  )
  canvas.addEventListener(
    'pointercancel',
    () => {
      down = null
    },
    { signal },
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (down && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) > 5) down = null
    },
    { signal },
  )
  canvas.addEventListener(
    'pointerup',
    (e) => {
      if (!down || e.pointerId !== down.pointerId) return
      down = null
      const rect = canvas.getBoundingClientRect()
      point.set(
        (2 * (e.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (e.clientY - rect.top)) / rect.height,
      )
      const lens = activeCamera?.() || camera
      lens.updateMatrixWorld()
      ray.setFromCamera(point, lens)
      const hit = ray.intersectObject(object, true).find((h) => {
        for (let node = h.object; node; node = node.parent) if (!node.visible) return false
        return h.object.matrixWorld.determinant() !== 0
      })
      const action = assets.selected.get(hit?.object)
      if (!action) return
      onSelect(action)
    },
    { signal },
  )
}
