import { Box3, Vector3 } from 'three'
export function measure(scene) {
  let triangles = 0,
    vertices = 0
  scene.updateMatrixWorld(true)
  scene.traverseVisible((o) => {
    if (!o.isMesh && !o.isLine && !o.isPoints) return
    const { index, attributes } = o.geometry
    const copies = o.isInstancedMesh ? o.count : 1
    vertices += attributes.position.count * copies
    if (o.isMesh) triangles += Math.floor((index?.count ?? attributes.position.count) / 3) * copies
  })
  const box = new Box3().setFromObject(scene, true)
  const dimensions = box
    .getSize(new Vector3())
    .toArray()
    .map((value) => Number((value * 1000).toFixed(3)))
  if (!vertices || box.isEmpty() || !dimensions.every(Number.isFinite) || !dimensions.some((d) => d > 0))
    throw Error('No visible geometry with measurable dimensions')
  return { triangles, vertices, dimensions }
}
