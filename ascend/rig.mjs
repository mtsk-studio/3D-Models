import { pitch, radius } from './controller.mjs'
// Bind once to the ASCEND glTF hierarchy, then call the returned function after each tick.
export function bind(root, n = root.userData?.storeys ?? 6) {
  const nodes = {},
    top = (n - 1) * pitch,
    hy = top + 4.95
  root.traverse((q) => {
    if (q.name) nodes[q.name] = q
  })
  const obj = (k) => nodes[k]
  function move(k, axis, v) {
    let node = obj(k)
    if (node) node.position[axis] = v
  }
  function rotate(k, axis, v) {
    let node = obj(k)
    if (node) node.rotation[axis] = v
  }
  function length(k, start, end) {
    let node = obj(k)
    if (node) {
      node.position.y = start
      node.scale.y = end - start
    }
  }
  function pair(k, t) {
    for (let side of [-1, 1]) move(k + (side < 0 ? '_Left' : '_Right'), 'x', side * (0.3 + 0.62 * t))
  }
  return function sync(s) {
    const y = s.y,
      cw = top - y + 0.12
    move('Car', 'y', y)
    move('Counterweight', 'y', cw)
    rotate('TractionSheave', 'z', -y / radius)
    for (let k of ['GovernorDrive', 'Tensioner']) rotate(k, 'x', -y / 0.221)
    length('CarRopes', y + 3.203, hy)
    length('WeightRopes', cw + 2.844, hy)
    const bend = y / 2 - 0.746
    move('FlexLoop', 'y', bend)
    length('FlexFixed', bend, top * 0.5 + 0.156)
    length('FlexCar', bend, y + 0.156)
    pair('CarDoor', s.door)
    const angle = 0.58 * (1 - s.lockStroke)
    rotate('CarDoor_Latch', 'z', angle)
    for (let name of ['Brake_L', 'Brake_R']) move(name, 'z', -0.224 - (1 - s.brakeStroke) * 0.012)
    for (let k of ['DoorPulley_L', 'DoorPulley_R']) rotate(k, 'z', (s.door * 0.62) / 0.077)
    for (let i = 0; i < n; i++) {
      const aligned = Math.abs(y - i * pitch) < 0.001
      pair('HallDoor_' + i, aligned ? s.door : 0)
      rotate('HallDoor_' + i + '_Latch', 'z', aligned ? angle : 0)
    }
  }
}
